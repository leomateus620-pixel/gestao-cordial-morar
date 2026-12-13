/**
 * CONTACT_PG_BIN=/path/to/postgresql-17/bin bunx tsx --test tests/atendimentos/contact.postgres.ts
 * Always initializes a disposable cluster. Never accepts a database URL or a listening TCP socket.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { actor, identity, request, schema } from "./contact-fixture";

test("PostgreSQL 17 · encaminhamentos simultâneos e transação de notificação", async (t) => {
  const bin = process.env.CONTACT_PG_BIN;
  assert.ok(bin, "Informe o diretório de binários de PostgreSQL 17 em CONTACT_PG_BIN.");
  const dir = mkdtempSync("/tmp/cordial-contacts-");
  const executable = (name: string, ...args: string[]) =>
    execFileSync(join(bin, name), args, { encoding: "utf8", stdio: "pipe" });
  let started = false;
  const db = postgres({
    username: "fixture",
    path: join(dir, ".s.PGSQL.55498"),
    database: "postgres",
    max: 5,
    onnotice: () => {},
    connect_timeout: 4,
  });
  t.after(async () => {
    await db.end({ timeout: 2 });
    if (started) executable("pg_ctl", "-D", dir, "-m", "fast", "stop");
    rmSync(dir, { recursive: true, force: true });
  });
  executable(
    "initdb",
    "-D",
    dir,
    "-U",
    "fixture",
    "--auth-local=trust",
    "--auth-host=reject",
    "--locale=C",
    "--encoding=UTF8",
  );
  executable(
    "pg_ctl",
    "-D",
    dir,
    "-o",
    "-p 55498 -h '' -k " + dir,
    "-l",
    join(dir, "server.log"),
    "start",
  );
  started = true;
  for (const file of await schema()) await db.unsafe(file);
  type Tx = postgres.TransactionSql;
  const login = async (sql: Tx) => {
    await sql`select set_config('qa.actor_id',${actor(1)},true)`;
    await sql`set local role authenticated`;
  };
  const preview = async (fields: typeof identity) =>
    db.begin(async (sql) => {
      await login(sql);
      const [r] =
        await sql`select public.attendance_resolve_contact(${sql.json(fields)}) as resolution`;
      return r.resolution;
    });
  const property = randomUUID();
  await db`insert into properties(id,codigo_cordial) values(${property},'C-100')`;
  const issue = async (
    tx: Tx,
    fields: typeof identity,
    command: ReturnType<typeof request>,
    ids: string[],
  ) => {
    const [r] =
      await tx`select public.attendance_record_contact(${tx.json(fields)},${tx.array(ids)}::uuid[],${tx.json(command)}) as receipt`;
    return r.receipt;
  };
  const race = async (
    first: (tx: Tx) => Promise<postgres.Row>,
    second: (tx: Tx) => Promise<postgres.Row>,
  ) => {
    // Hold the successful first transaction OPEN until PostgreSQL itself confirms
    // that another backend is waiting on the advisory lock.
    let signal!: () => void, finish!: () => void;
    const ready = new Promise<void>((resolve) => {
      signal = resolve;
    });
    const hold = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const one = db.begin(async (tx) => {
      await login(tx);
      const value = await first(tx);
      signal();
      await hold;
      return value;
    });
    await Promise.race([ready, one]);
    const two = db.begin(async (tx) => {
      await login(tx);
      return second(tx);
    });
    let blocked = false;
    try {
      for (let i = 0; i < 80 && !blocked; i++) {
        const [{ waiting }] =
          await db`SELECT count(*)::int AS waiting FROM pg_locks WHERE locktype='advisory' AND NOT granted`;
        blocked = waiting > 0;
        if (!blocked) await pause(15);
      }
    } finally {
      finish();
    }
    const results = await Promise.all([one, two]);
    assert.equal(blocked, true, "A segunda sessão precisa aguardar a transação concorrente.");
    return results;
  };
  await t.test("dois primeiros envios, com e sem imóvel, aguardam a mesma identidade", async () => {
    for (const withProperty of [true, false]) {
      const fields = {
        ...identity,
        telefone: withProperty ? "55999010203" : "55999010204",
        email: withProperty ? "primeiro@example.invalid" : "segundo@example.invalid",
      };
      const other = { ...fields, telefone: "+55 " + fields.telefone, email: "" };
      const a = await preview(fields),
        b = await preview(other);
      assert.equal(a.kind, "none");
      assert.equal(b.kind, "none");
      const [left, right] = await race(
        (tx) => issue(tx, fields, request(a.token), withProperty ? [property] : []),
        (tx) => issue(tx, other, request(b.token), withProperty ? [] : [property]),
      );
      assert.equal(left.kind, "created");
      assert.equal(right.kind, "needs_review");
      const [totals] =
        await db`select count(*)::int as cards from attendances where telefone=${fields.telefone} or telefone=${other.telefone}`;
      assert.equal(totals.cards, 1);
    }
  });
  await t.test(
    "inputs sem telefone e e-mail em comum ainda serializam pelo cliente canônico",
    async () => {
      const customer = randomUUID();
      await db`insert into clients(id,brand,created_by,full_name,phone,email)
      values(${customer},'cordial',${actor(1)},'Cliente da loja','55988776543','loja@example.invalid')`;
      const a = { ...identity, cliente_id: customer, telefone: "55988776543", email: "" };
      const b = {
        ...identity,
        cliente_id: customer,
        telefone: "51987771230",
        email: "loja@example.invalid",
      };
      const x = await preview(a),
        y = await preview(b);
      const [left, right] = await race(
        (tx) => issue(tx, a, request(x.token), []),
        (tx) => issue(tx, b, request(y.token), [property]),
      );
      assert.equal(left.kind, "created");
      assert.equal(right.kind, "needs_review");
      const [totals] =
        await db`select count(*)::int as cards from attendances where cliente_id=${customer}`;
      assert.equal(totals.cards, 1);
    },
  );
  const fields = { ...identity, telefone: "55999010203", email: "primeiro@example.invalid" };
  const match = await preview(fields);
  const id = match.candidates[0].id;
  const once = request(match.token, id);
  await t.test(
    "a notificação falha depois do INSERT do evento e o conjunto inteiro reverte",
    async () => {
      await db.unsafe(`CREATE FUNCTION qa_fail_notification() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
     IF NOT EXISTS(SELECT FROM public.attendance_history WHERE event_type='customer_recontact') THEN RAISE EXCEPTION 'evento não gravado'; END IF;
     RAISE EXCEPTION 'falha controlada';
    END $$;
    CREATE TRIGGER qa_fail BEFORE INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION qa_fail_notification();`);
      await assert.rejects(
        db.begin(async (tx) => {
          await login(tx);
          return issue(tx, fields, once, []);
        }),
        /falha controlada/,
      );
      const [after] =
        await db`select (select count(*)::int from attendance_history where event_type='customer_recontact') as contacts,
    (select count(*)::int from notifications) as alerts,(select count(*)::int from attendance_crm.contact_receipts where outcome='contact_registered') as receipts`;
      assert.deepEqual({ ...after }, { contacts: 0, alerts: 0, receipts: 0 });
      await db`drop trigger qa_fail on notifications`;
    },
  );
  await t.test("mesma chave em duas sessões e resposta perdida recuperam um evento", async () => {
    const operation = (tx: Tx) => issue(tx, fields, once, []);
    const [a, b] = await race(operation, operation);
    const replay = await db.begin(async (tx) => {
      await login(tx);
      return operation(tx);
    });
    assert.equal(a.eventId, b.eventId);
    assert.equal(b.replayed, true);
    assert.deepEqual(replay, b);
    assert.equal(a.id, id);
  });
  await t.test(
    "dois retornos genuínos com texto idêntico persistem, sem duplicação no correio",
    async () => {
      const operation = (tx: Tx) => issue(tx, fields, request(match.token, id), []);
      const [a, b] = await race(operation, operation);
      assert.equal(a.kind, "contact_registered");
      assert.equal(b.kind, "contact_registered");
      assert.notEqual(a.eventId, b.eventId);
      await Promise.all([
        db`select public.queue_attendance_contact_emails()`,
        db`select public.queue_attendance_contact_emails()`,
      ]);
      const [result] =
        await db`select (select count(*)::int from attendance_history where event_type='customer_recontact') as contacts,
   (select count(distinct dedup_key)::int from notifications) as alerts,(select count(*)::int from qa_mail) as emails,
   (select count(distinct body->>'idempotency_key')::int from qa_mail) as keys,
   (select count(*)::int from attendance_assignments where attendance_id=${id}) as assignments`;
      assert.deepEqual(
        { ...result },
        { contacts: 3, alerts: 3, emails: 3, keys: 3, assignments: 1 },
      );
    },
  );
});
