import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { actor, identity, request, schema } from "./contact-fixture";
type RecordInput = Record<string, unknown>;
type Result = {
  kind: string;
  token: string;
  id: string;
  eventId: string;
  historicalOnly: number;
  replayed: boolean;
  reason: string;
  propertyId?: string;
  candidates: {
    id: string;
    brokerId: string;
    closed: boolean;
    canRegister: boolean;
    legacy: boolean;
    lastContact: string;
  }[];
};
test("Registro transacional de contatos", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  for (const file of await schema()) await db.exec(file);
  async function row<T = RecordInput>(text: string, args: unknown[] = []) {
    const r = await db.query<T>(text, args);
    return r.rows[0];
  }
  async function login(i = 1) {
    await db.exec("RESET ROLE; SET qa.actor_id='" + actor(i) + "'; SET ROLE authenticated;");
  }
  const preview = async (fields: RecordInput = identity) =>
    (await row<{ r: Result }>("SELECT public.attendance_resolve_contact($1::jsonb) r", [fields])).r;
  const submit = async (command: RecordInput, ids: string[] = [], fields: RecordInput = identity) =>
    (
      await row<{ r: Result }>(
        "SELECT public.attendance_record_contact($1::jsonb,$2::uuid[],$3::jsonb) r",
        [fields, ids, command],
      )
    ).r;
  await login();
  const initial = await preview();
  assert.equal(initial.kind, "none");
  const first = request(initial.token);
  const created = await submit(first);
  assert.equal(created.kind, "created");
  const found = await preview();
  assert.equal(found.kind, "match");
  const { id } = created;
  const saved = await submit(request(found.token, id));
  assert.equal(saved.kind, "contact_registered");
  assert.equal(saved.id, id);
  const root = () => db.exec("RESET ROLE");
  const card = async (cardId = id) => row("select * from attendances where id=$1", [cardId]);
  const inspect = async () =>
    row(
      "select count(*)::int as events from attendance_history where event_type='customer_recontact' and attendance_id=$1",
      [id],
    );
  const links = async (cardId = id) =>
    (
      await db.query<{ property_id: string; position: number }>(
        "select property_id,position from attendance_crm.property_links where attendance_id=$1 order by position",
        [cardId],
      )
    ).rows;

  await t.test(
    "20, 30 e 120 dias mantêm a identidade, a etapa, a proposta, o histórico inicial e o primeiro acesso",
    async () => {
      await root();
      await db.exec(
        "UPDATE attendances SET created_at=clock_timestamp()-interval '150 days',opened_at=clock_timestamp()-interval '149 days'",
      );
      const before = await card();
      for (const days of [20, 30, 120]) {
        await login();
        const fields = {
          ...identity,
          telefone: "+55 (55) 99901 0203",
          email: "  NOME@example.INVALID ",
          status: "novo",
          pipeline_stage: "primeiro_contato",
          origem: "site",
          proximo_retorno: null,
          observacoes: "não sobrescrever",
          historico_inicial: "não sobrescrever",
        };
        const p = await preview(fields);
        assert.equal(p.kind, "match");
        const command = request(p.token, id, {
          contactedAt: new Date(Date.now() - (150 - days) * 86400000).toISOString(),
        });
        const answer = await submit(command, [], fields);
        assert.equal(answer.kind, "contact_registered");
        assert.equal(answer.id, id);
        assert.deepEqual(await submit(command, [], fields), { ...answer, replayed: true });
        assert.equal(
          (await submit({ ...command, summary: "Outro texto" }, [], fields)).reason,
          "request",
        );
      }
      await root();
      assert.deepEqual(await card(), before);
      assert.equal(before.corretor_nome, "Responsável");
      assert.deepEqual(await inspect(), { events: 4 });
      assert.deepEqual(
        await row(
          "select count(*)::int as assignments from attendance_assignments where first_opened_at is not null",
        ),
        { assignments: 1 },
      );
      const notes = (
        await db.query<{
          link: string;
          dedup_key: string;
          user_id: string;
          event: string;
          metadata: { channel: string; brokerId: string; summary: string };
        }>(
          "select n.user_id,n.link,n.dedup_key,h.id event,h.metadata from notifications n join attendance_history h on n.link like '%'||h.id::text where n.entity_id=$1",
          [id],
        )
      ).rows;
      assert.equal(notes.length, 4);
      for (const n of notes) {
        assert.equal(n.user_id, actor(2));
        assert.equal(n.metadata.channel, "ligacao");
        assert.equal(n.metadata.brokerId, actor(2));
        assert.equal(n.dedup_key, "customer_recontact:" + n.event + ":" + actor(2));
        assert.equal(n.link, "/atendimentos?id=" + id + "&contato=" + n.event);
      }
    },
  );
  await t.test(
    "o DDD nunca é descartado, sinais divergentes não escolhem o card mais recente",
    async () => {
      await login();
      const different = { ...identity, telefone: "(51) 99901-0203", email: "" };
      const review = await preview(different);
      assert.equal(review.kind, "review");
      assert.equal(review.candidates[0].legacy, true);
      assert.equal(
        (await submit(request(review.token, id, { confirmed: true }), [], different)).kind,
        "needs_review",
      );
      assert.equal(
        (
          await submit(
            request(review.token, id, {
              intent: "distinct",
              confirmed: true,
              reason: "DDD diferente e outro cliente",
            }),
            [],
            different,
          )
        ).kind,
        "created",
      );
      const conflict = await preview({ ...identity, telefone: different.telefone });
      assert.equal(conflict.kind, "review");
      assert.equal(conflict.candidates.length, 2);
      assert.equal(
        (await submit(request(conflict.token), [], { ...identity, telefone: different.telefone }))
          .kind,
        "needs_review",
      );
      assert.equal((await preview({ ...identity, email: "outra@example.invalid" })).kind, "review");
      assert.equal((await preview({ ...identity, cliente_nome: "Outra pessoa" })).kind, "review");
      assert.equal(
        (await preview({ ...identity, telefone: "55123456789", email: "" })).kind,
        "none",
      );
    },
  );
  await t.test(
    "a mesma pessoa em outra marca, finalidade ou carteira não mistura histórico",
    async () => {
      await login();
      assert.equal((await preview({ ...identity, imobiliaria: "morar" })).kind, "none");
      assert.equal((await preview({ ...identity, imobiliaria: "ambas" })).kind, "none");
      assert.equal((await preview({ ...identity, finalidade: "aluguel" })).kind, "none");
      assert.equal((await preview({ ...identity, finalidade: "ambos" })).kind, "review");
      const other = { ...identity, corretor_id: actor(3) };
      const p = await preview(other);
      assert.ok(p.candidates.every((m) => !m.canRegister));
      assert.equal((await submit(request(p.token), [], other)).kind, "needs_review");
      await login(3);
      const hidden = await preview(other);
      assert.equal(hidden.kind, "unavailable");
      assert.equal(hidden.candidates.length, 0);
      assert.doesNotMatch(JSON.stringify(hidden), new RegExp(id + "|" + actor(2)));
      assert.deepEqual(
        (
          await db.query("select * from find_attendance_contact_matches($1,$2,null)", [
            identity.telefone,
            identity.email,
          ])
        ).rows,
        [],
      );
      assert.equal((await preview({ ...other, imobiliaria: "ambas" })).kind, "none");
      await assert.rejects(preview({ ...other, imobiliaria: "morar" }));
      await login(6);
      await assert.rejects(preview());
      // The operator only has Morar and broker 3 only has Cordial. "Ambas" cannot bridge them.
      await assert.rejects(preview({ ...other, imobiliaria: "ambas" }));
      assert.equal((await preview({ ...identity, imobiliaria: "ambas" })).kind, "none");
      await login(2);
      assert.equal((await db.query("select * from notifications")).rows.length, 4);
      for (const role of [4, 5]) {
        await login(role);
        await assert.rejects(preview());
        await assert.rejects(submit(first));
        await assert.rejects(db.exec("select * from attendance_crm.contact_receipts"));
        await assert.rejects(db.exec("select public.queue_attendance_contact_emails()"));
      }
      await login();
      await assert.rejects(
        db.exec(
          "insert into public.attendances(created_by,cliente_nome) values(auth.uid(),'Fora do fluxo')",
        ),
      );
      await assert.rejects(
        db.exec(
          "select public.attendance_save_with_linked_properties(null,'{\"cliente_nome\":\"Antigo\"}','{}','[]',null)",
        ),
      );
    },
  );
  await t.test("revalida corretor, marca e finalidade sob trava depois da prévia", async () => {
    const fields = { ...identity, telefone: "51997776655", email: "" };
    const initial = await preview(fields);
    const a = await submit(request(initial.token), [], fields);
    for (const patch of [
      "corretor_id='" + actor(3) + "'",
      "imobiliaria='morar'",
      "finalidade='aluguel'",
    ]) {
      const p = await preview(fields);
      assert.equal(p.kind, "match");
      await root();
      await db.exec("update attendances set " + patch + " where id='" + a.id + "'");
      await login();
      assert.equal((await submit(request(p.token, a.id), [], fields)).kind, "needs_review");
      await root();
      await db.query(
        "update attendances set corretor_id=$1,imobiliaria='cordial',finalidade='compra' where id=$2",
        [actor(2), a.id],
      );
      await login();
    }
  });
  await t.test(
    "encerrado recebe apenas histórico ou um novo negócio expressamente justificado",
    async () => {
      const fields = { ...identity, telefone: "55991324567", email: "" };
      const old = await submit(request((await preview(fields)).token), [], fields);
      await root();
      await db.query(
        "update attendances set status='fechado',pipeline_stage='fechamento',venda_id=gen_random_uuid() where id=$1",
        [old.id],
      );
      const before = await card(old.id);
      await login();
      const p = await preview(fields);
      assert.equal(p.kind, "closed");
      assert.equal((await submit(request(p.token, old.id), [], fields)).kind, "needs_review");
      assert.equal(
        (await submit(request(p.token, old.id, { confirmed: true }), [], fields)).id,
        old.id,
      );
      assert.deepEqual(await card(old.id), before);
      const another = request(p.token, old.id, { intent: "new_deal", confirmed: true });
      assert.equal((await submit(another, [], fields)).kind, "needs_review");
      const next = await submit(
        { ...another, reason: "Nova negociação após a primeira compra" },
        [],
        fields,
      );
      assert.equal(next.kind, "created");
      assert.notEqual(next.id, old.id);
      assert.deepEqual(
        await row("select metadata->>'originId' origin from attendance_history where id=$1", [
          next.eventId,
        ]),
        { origin: old.id },
      );
      assert.equal((await preview(fields)).kind, "review");
    },
  );
  await t.test(
    "imóveis canônicos preservam o principal e as vagas. O sexto fica no histórico",
    async () => {
      await root();
      const props = Array.from({ length: 8 }, () => randomUUID());
      for (const [i, p] of props.entries()) {
        await db.query(
          "insert into properties(id,codigo_cordial,codigo_morar,providers,carteira) values($1,$2,$3,'{cordial,morar}','ambas')",
          [p, "C-" + i, "M-" + i],
        );
      }
      await login();
      const f = { ...identity, telefone: "51983004005", email: "" };
      const initial = await preview(f);
      const a = await submit(request(initial.token), props.slice(0, 4), f);
      assert.equal((await card(a.id)).imovel_id, props[0]);
      const p = await preview(f);
      const more = await submit(
        request(p.token, a.id),
        [props[0], props[4], props[4], props[5]],
        f,
      );
      assert.equal(more.historicalOnly, 1);
      const h = await row<{ metadata: { properties: { id: string; code: string }[] } }>(
        "select metadata from attendance_history where id=$1",
        [more.eventId],
      );
      assert.deepEqual(
        h.metadata.properties.map((p) => p.id),
        [props[0], props[4], props[5]],
      );
      assert.deepEqual(
        h.metadata.properties.map((p) => p.code),
        ["C-0", "C-4", "C-5"],
      );
      assert.equal((await card(a.id)).imovel_id, props[0]);
      await root();
      assert.deepEqual(
        (await links(a.id)).map((p) => p.property_id),
        props.slice(0, 5),
      );
      await login();
      const next = await preview(f);
      const full = await submit(request(next.token, a.id), [props[6], props[7]], f);
      assert.equal(full.historicalOnly, 2);
      const replace = await submit(
        request(next.token, a.id, { primaryId: props[6] }),
        [props[6]],
        f,
      );
      assert.equal(replace.kind, "needs_review");
      await root();
      await db.query("update properties set is_draft=true where id=$1", [props[7]]);
      const counts = await row("select count(*) alerts from notifications");
      await login();
      const unavailable = await submit(request(next.token, a.id), [props[6], props[7]], f);
      assert.equal(unavailable.kind, "needs_review");
      assert.equal(unavailable.propertyId, props[7]);
      await root();
      assert.deepEqual(await row("select count(*) alerts from notifications"), counts);
      assert.equal((await links(a.id)).length, 5);
      await db.query("delete from properties where id=$1", [props[5]]);
      assert.deepEqual(
        (await row("select metadata from attendance_history where id=$1", [more.eventId])).metadata,
        h.metadata,
      );
      await login();
      const bare = { ...f, telefone: "51983004006" };
      const empty = await submit(request((await preview(bare)).token), [], bare);
      const add = await submit(request((await preview(bare)).token, empty.id), [props[0]], bare);
      assert.equal(add.kind, "contact_registered");
      assert.equal((await card(empty.id)).imovel_id, null);
      const pick = await submit(
        request((await preview(bare)).token, empty.id, { primaryId: props[1] }),
        [props[1]],
        bare,
      );
      assert.equal(pick.kind, "contact_registered");
      assert.equal((await card(empty.id)).imovel_id, props[1]);
      await root();
      assert.deepEqual(
        (await links(empty.id)).map((p) => p.property_id),
        [props[1], props[0]],
      );
    },
  );
  await t.test(
    "prioriza cadastro verificável, protege identidades conflitantes e não une por nome",
    async () => {
      await root();
      const client = randomUUID(),
        other = randomUUID();
      for (const c of [client, other])
        await db.query(
          "insert into clients(id,brand,full_name,phone,created_by) values ($1,'cordial','Identidade',$2,$3)",
          [c, c === client ? "51988880001" : "51988880002", actor()],
        );
      await login();
      const f = { ...identity, telefone: "51988880001", cliente_id: client, email: "" };
      const a = await submit(request((await preview(f)).token), [], f);
      const linked = await preview({
        ...f,
        telefone: "51976543210",
        cliente_nome: "Nome atualizado",
      });
      assert.equal(linked.kind, "match");
      assert.equal(linked.candidates[0].id, a.id);
      const review = await preview({ ...f, cliente_id: other });
      assert.equal(review.kind, "review");
      assert.equal(review.candidates[0].canRegister, false);
      await assert.rejects(preview({ ...f, imobiliaria: "morar" }));
      await login(3);
      await assert.rejects(preview({ ...f, corretor_id: actor(3) }));
    },
  );
  await t.test(
    "Marca antiga da atribuição não amplia nem oculta o escopo da notificação atual",
    async () => {
      await root();
      await db.query(
        "update attendance_assignments set imobiliaria='morar' where attendance_id=$1",
        [id],
      );
      await db.query("update profiles set agencies='{cordial}' where id=$1", [actor(2)]);
      await login(2);
      const visible = async () =>
        (
          await db.query(
            "select link from list_my_notifications() where entity_id=$1 and imobiliaria='cordial'",
            [id],
          )
        ).rows.length;
      assert.ok((await visible()) > 0);
      await root();
      await db.query("update profiles set agencies='{morar}' where id=$1", [actor(2)]);
      await login(2);
      assert.equal(await visible(), 0);
      await root();
      await db.query("update profiles set agencies='{cordial,morar}' where id=$1", [actor(2)]);
      await db.query(
        "update attendance_assignments set imobiliaria='cordial' where attendance_id=$1",
        [id],
      );
    },
  );
  await t.test(
    "fila só do corretor, com revalidação de acesso e supressão antes do despacho",
    async () => {
      await root();
      await db.exec("SET ROLE service_role");
      const initial = await row<{ n: number }>("select queue_attendance_contact_emails() n");
      assert.ok(initial.n > 0);
      assert.deepEqual(await row("select queue_attendance_contact_emails() n"), { n: 0 });
      const check = async () =>
        (
          await row<{ ok: boolean }>("select attendance_contact_email_allowed($1,$2) ok", [
            saved.eventId,
            "agente@example.invalid",
          ])
        ).ok;
      assert.equal(await check(), true);
      await root();
      const payload = await row<{
        body: { to: string; message_id: string; idempotency_key: string };
      }>("select body from qa_mail where body->>'message_id'=$1", [saved.eventId]);
      assert.equal(payload.body.to, "agente@example.invalid");
      assert.equal(
        payload.body.idempotency_key,
        "customer_recontact:" + saved.eventId + ":" + actor(2),
      );
      assert.doesNotMatch(
        JSON.stringify(payload.body),
        /Cliente de Teste|Solicitou|telefone|nome@example|Duas vagas/,
      );
      assert.deepEqual(
        await row("select count(*)::int as sent from email_send_log where status='sent'"),
        { sent: 0 },
      );
      await db.exec("insert into suppressed_emails values ('agente@example.invalid')");
      assert.equal(await check(), false);
      await db.exec("delete from suppressed_emails");
      await db.query("update profiles set agencies='{morar}' where id=$1", [actor(2)]);
      assert.equal(await check(), false);
      await db.query("update profiles set agencies='{cordial,morar}' where id=$1", [actor(2)]);
      await login(2);
      const received = await row<{ id: string; link: string }>(
        "select id,link from list_my_notifications() where entity_id=$1 limit 1",
        [id],
      );
      assert.ok(received.link.includes("&contato="));
      const unread = async () =>
        (
          await row<{ n: number }>(
            "select (get_my_notification_summary()->>'unread_total')::int as n",
          )
        ).n;
      const before = await unread();
      const prior = (
        await db.query("select id from notifications where entity_id=$1 and not lida", [id])
      ).rows.length;
      assert.ok(prior > 0 && before >= prior);
      await root();
      await db.query("update attendances set corretor_id=$1 where id=$2", [actor(3), id]);
      assert.equal(await check(), false);
      await login(2);
      assert.equal(
        (await db.query("select * from notifications where entity_id=$1", [id])).rows.length,
        0,
      );
      assert.equal(
        (await db.query("select link from list_my_notifications() where entity_id=$1", [id])).rows
          .length,
        0,
      );
      assert.equal(await unread(), before - prior);
      await assert.rejects(
        row("select mark_notification_read($1)", [received.id]),
        /notification unavailable/,
      );
      assert.equal(
        (await row<{ n: number }>("select mark_all_notifications_read() as n")).n,
        before - prior,
      );
      await root();
      assert.deepEqual(await row("select lida from notifications where id=$1", [received.id]), {
        lida: false,
      });
      assert.deepEqual(await row("select count(*)::int as queued from qa_push"), { queued: 0 });
      await db.query("update attendances set corretor_id=$1 where id=$2", [actor(2), id]);
      await login(2);
      assert.equal(
        (await db.query("select link from list_my_notifications() where entity_id=$1", [id])).rows
          .length,
        0,
      );
      await root();
      // Other kinds keep their pre-existing delivery and read behavior.
      await db.query(
        "insert into notifications(user_id,tipo,assignment_id,category,imobiliaria) select $1,'sistema',id,'system','cordial' from attendance_assignments limit 1",
        [actor(2)],
      );
      assert.deepEqual(await row("select count(*)::int as queued from qa_push"), { queued: 1 });
      await login(2);
      assert.equal(await unread(), 1);
      assert.equal(
        (await row("select tipo from list_my_notifications() where tipo='sistema'")).tipo,
        "sistema",
      );
    },
  );

  await t.test(
    "secundários sem principal continuam secundários em edição e só mudam por promoção explícita",
    async () => {
      await root();
      const x = randomUUID(),
        y = randomUUID();
      for (const [i, id] of [x, y].entries())
        await db.query("insert into properties(id,codigo_cordial) values($1,$2)", [id, "AL-" + i]);
      const f = { ...identity, telefone: "55972341020", email: "" };
      await login();
      const a = await submit(request((await preview(f)).token), [], f);
      await submit(request((await preview(f)).token, a.id), [x, y], f);
      await root();
      assert.deepEqual(
        (await links(a.id)).map((i) => i.position),
        [1, 2],
      );
      await login();
      await db.query(
        `select attendance_save_with_linked_properties(a.id,'{"_secondary_only":true}',
     array(select (v->>'linkId')::uuid from attendance_linked_properties(a.id) v),
     jsonb_build_array(jsonb_build_object('propertyId',$2::uuid)),a.updated_at)
     from attendances a where a.id=$1`,
        [a.id, x],
      );
      assert.equal((await card(a.id)).imovel_id, null);
      await root();
      assert.deepEqual(await links(a.id), [{ property_id: x, position: 1 }]);
      await login();
      const pick = await submit(request((await preview(f)).token, a.id, { primaryId: x }), [x], f);
      assert.equal(pick.kind, "contact_registered");
      assert.equal((await card(a.id)).imovel_id, x);
      await root();
      assert.deepEqual(await links(a.id), [{ property_id: x, position: 0 }]);
    },
  );
  await t.test(
    "telefone compartilhado exige escolha explícita e dois cadastros verificáveis para distinguir pessoas",
    async () => {
      await root();
      const first = randomUUID(),
        second = randomUUID(),
        phone = "51967430823";
      const base = { ...identity, telefone: phone, email: "" };
      for (const ref of [first, second])
        await db.query(
          "insert into clients(id,brand,full_name,phone,created_by) values($1,'cordial','Família',$2,$3)",
          [ref, phone, actor()],
        );
      await login();
      assert.equal((await preview(base)).kind, "identity");
      const f = { ...base, cliente_id: first },
        s = { ...base, cliente_id: second };
      const a = await submit(request((await preview(f)).token), [], f);
      assert.equal(a.kind, "created");
      const r = await preview(s);
      assert.equal(r.kind, "review");
      assert.equal(r.candidates[0].canRegister, false);
      assert.equal(
        (await submit(request(r.token, a.id, { confirmed: true }), [], s)).kind,
        "needs_review",
      );
      assert.equal(
        (
          await submit(
            request(r.token, a.id, {
              intent: "distinct",
              confirmed: true,
              reason: "Telefone da família, segundo cadastro verificado",
            }),
            [],
            s,
          )
        ).kind,
        "created",
      );
      const other = await preview(s);
      assert.equal(other.candidates.length, 2);
      assert.equal(
        (
          await submit(
            request(other.token, a.id, {
              intent: "distinct",
              confirmed: true,
              reason: "Mesmo segundo cadastro",
            }),
            [],
            s,
          )
        ).kind,
        "needs_review",
      );
      assert.deepEqual(
        await row(
          "select count(*)::int as cards,count(distinct cliente_id)::int as clients from attendances where telefone=$1",
          [phone],
        ),
        { cards: 2, clients: 2 },
      );
      assert.equal(
        (
          await db.query(
            "select id from attendance_history where event_type='customer_recontact' and attendance_id=$1",
            [a.id],
          )
        ).rows.length,
        0,
      );
    },
  );

  await t.test(
    "consulta por card conserva a etapa de outro atendimento depois de mais de mil notas",
    async () => {
      await root();
      const [other] = await db
        .query<{ id: string }>("select id from attendances where id<>$1 limit 1", [id])
        .then((r) => r.rows);
      await db.query(
        `insert into attendance_history(attendance_id,event_type,actor_id,previous_value,new_value)
      values($1,'stage_change',$2,'{"pipeline_stage":"visita"}','{"pipeline_stage":"proposta"}')`,
        [id, actor()],
      );
      await db.query(
        `insert into attendance_history(attendance_id,event_type,description)
     select $1,'note',i::text from generate_series(1,1100) i`,
        [other.id],
      );
      await login();
      const cards = await db.query<{
        attendance_id: string;
        contacts: number;
        stage_to: string;
        stage_from: string;
        last_contact: string;
      }>("select * from attendance_card_activity($1)", [[other.id, id]]);
      assert.equal(cards.rows.length, 2);
      const activity = cards.rows.find((c) => c.attendance_id === id)!;
      assert.equal(activity.contacts, 4);
      assert.ok(activity.last_contact);
      assert.equal(activity.stage_from, "visita");
      assert.equal(activity.stage_to, "proposta");
      assert.equal(
        (await db.query("select * from attendance_card_activity($1)", [Array(101).fill(id)])).rows
          .length,
        0,
      );
    },
  );
});
