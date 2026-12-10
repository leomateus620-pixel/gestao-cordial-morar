import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const ADMIN = randomUUID();
const SECRETARIA = randomUUID();
const DONO = randomUUID();
const OUTRO = randomUUID();

const SCHEMA = `
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE TYPE public.app_role AS ENUM ('admin','secretaria','corretor','financeiro','meta_reviewer','atendimentos_viewer');
CREATE TABLE public.user_roles(user_id uuid, role public.app_role);
CREATE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql STABLE AS
 $$ SELECT exists(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role) $$;
CREATE FUNCTION public.is_meta_reviewer() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT public.has_role(auth.uid(),'meta_reviewer') $$;
CREATE FUNCTION public.is_atendimentos_viewer() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT public.has_role(auth.uid(),'atendimentos_viewer') $$;
CREATE FUNCTION public._try_uuid(text) RETURNS uuid LANGUAGE plpgsql IMMUTABLE AS $$ BEGIN RETURN $1::uuid; EXCEPTION WHEN OTHERS THEN RETURN NULL; END $$;
CREATE TABLE public.profiles(id uuid PRIMARY KEY, nome text);
CREATE TABLE public.agenciamentos(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), corretor_id text NOT NULL, finalidade text, imobiliaria text NOT NULL DEFAULT 'ambas',
  endereco text NOT NULL DEFAULT 'Rua Teste, 10', bairro text, data_agenciamento date NOT NULL, status text NOT NULL DEFAULT 'em_andamento',
  placa_instalada boolean NOT NULL DEFAULT false, validado boolean NOT NULL DEFAULT false, codigo_cordial text, codigo_morar text,
  fotos_horizontal boolean NOT NULL DEFAULT true, fotos_vertical boolean NOT NULL DEFAULT true,
  cadastrado_morar boolean NOT NULL DEFAULT true, cadastrado_cordial boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TABLE public.agenciamento_bonuses(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), corretor_id uuid NOT NULL, corretor_nome text, categoria text NOT NULL,
  periodo_ref date, nivel int NOT NULL, listings_count int NOT NULL DEFAULT 0, placas_count int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pendente', achieved_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX agenciamento_bonuses_unique_idx ON public.agenciamento_bonuses (corretor_id, categoria, COALESCE(periodo_ref, '1900-01-01'::date), nivel);
CREATE TABLE public.notified(bonus_id uuid);
CREATE FUNCTION public.agenciamento_bonus_notify(_bonus public.agenciamento_bonuses) RETURNS void LANGUAGE sql AS
 $$ INSERT INTO public.notified VALUES (_bonus.id) $$;
`;

const TRIGGER = `CREATE TRIGGER agenciamentos_bonus_sync_trg AFTER INSERT OR DELETE OR UPDATE ON public.agenciamentos
  FOR EACH ROW EXECUTE FUNCTION public.agenciamentos_bonus_sync();`;

async function migration() {
  return readFile(
    process.env["BONUS_SQL"] ??
      new URL("../../drizzle/migrations/0151_agenciamento_bonus_items.sql", import.meta.url),
    "utf8",
  );
}

async function setup(t: import("node:test").TestContext, seed?: (db: PGlite) => Promise<void>) {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(SCHEMA);
  await db.query(
    "INSERT INTO user_roles VALUES ($1,'admin'),($2,'secretaria'),($3,'corretor'),($4,'corretor')",
    [ADMIN, SECRETARIA, DONO, OUTRO],
  );
  await db.query("INSERT INTO profiles VALUES ($1,'Ricardo'),($2,'Sec'),($3,'Felipe'),($4,'Outro')", [
    ADMIN,
    SECRETARIA,
    DONO,
    OUTRO,
  ]);
  if (seed) await seed(db);
  await db.exec(await migration());
  await db.exec(TRIGGER);
  return db;
}

const as = (db: PGlite, uid: string | null) =>
  db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [uid ?? ""]);

type Opt = { placa?: boolean; date?: string; finalidade?: string; corretor?: string; vertical?: boolean; cordial?: string };
async function ag(db: PGlite, o: Opt = {}) {
  const r = await db.query<{ id: string }>(
    `INSERT INTO agenciamentos(corretor_id, finalidade, data_agenciamento, placa_instalada, fotos_vertical, codigo_cordial)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [o.corretor ?? DONO, o.finalidade ?? "venda", o.date ?? "2026-10-05", o.placa ?? false, o.vertical ?? true, o.cordial ?? null],
  );
  return r.rows[0]!.id;
}

/** 8 captações de venda válidas em 10/2026, 4 com placa: cria a bonificação nº 1. */
async function salesBonus(db: PGlite) {
  const ids: string[] = [];
  for (let i = 0; i < 8; i++) ids.push(await ag(db, { placa: i < 4, cordial: String(1395 + i) }));
  const b = await db.query<{ id: string; status: string }>("SELECT id, status FROM agenciamento_bonuses");
  assert.equal(b.rows.length, 1);
  return { bonusId: b.rows[0]!.id, ids };
}

type Detail = {
  validos: number;
  placas_validas: number;
  incompleta: boolean;
  itens: Array<{ agenciamento_id: string; conta: boolean; motivos: string[]; codigo_cordial: string | null }>;
  trocas: Array<{ origem: string; motivo: string; feito_por: string | null }>;
};
async function detail(db: PGlite, bonusId: string) {
  const r = await db.query<{ d: Detail[] }>("SELECT agenciamento_bonus_details($1) d", [bonusId]);
  return r.rows[0]!.d[0]!;
}
const status = async (db: PGlite, id: string) =>
  (await db.query<{ status: string; cancelamento_origem: string | null }>(
    "SELECT status, cancelamento_origem FROM agenciamento_bonuses WHERE id=$1",
    [id],
  )).rows[0]!;
const swap = (db: PGlite, bonus: string, out: string, inc: string, motivo = "Imóvel substituído") =>
  db.query("SELECT agenciamento_bonus_swap_item($1,$2,$3,$4)", [bonus, out, inc, motivo]);

test("a bonificação nasce com os 8 imóveis vinculados e um agenciamento só entra em uma bonificação ativa", async (t) => {
  const db = await setup(t);
  const { bonusId, ids } = await salesBonus(db);
  await as(db, DONO);
  const d = await detail(db, bonusId);
  assert.equal(d.validos, 8);
  assert.equal(d.placas_validas, 4);
  assert.equal(d.incompleta, false);
  assert.deepEqual(d.itens.map((i) => i.codigo_cordial).sort(), ["1395", "1396", "1397", "1398", "1399", "1400", "1401", "1402"]);
  assert.equal((await db.query("SELECT 1 FROM notified")).rows.length, 1);
  await assert.rejects(
    db.query("INSERT INTO agenciamento_bonus_items(bonus_id, agenciamento_id, origem) VALUES ($1,$2,'automatico')", [bonusId, ids[0]]),
    /agenciamento_bonus_items_active_agenciamento_idx/,
  );
});

test("item que deixa de valer é trocado sozinho por um livre do mesmo mês; sem livre, fica incompleta e não cancela", async (t) => {
  const db = await setup(t);
  const { bonusId, ids } = await salesBonus(db);
  await as(db, ADMIN);

  await db.query("UPDATE agenciamentos SET fotos_vertical=false WHERE id=$1", [ids[7]]);
  let d = await detail(db, bonusId);
  assert.equal((await status(db, bonusId)).status, "pendente");
  assert.equal(d.validos, 7);
  assert.equal(d.incompleta, true);
  assert.deepEqual(d.itens.find((i) => i.agenciamento_id === ids[7])?.motivos, ["Sem fotos verticais"]);
  await assert.rejects(
    db.query("UPDATE agenciamento_bonuses SET status='aprovada' WHERE id=$1", [bonusId]),
    /Bonificação incompleta: 7 de 8/,
  );

  const livre = await ag(db, { cordial: "1500" });
  d = await detail(db, bonusId);
  assert.equal(d.validos, 8);
  assert.equal(d.incompleta, false);
  assert.ok(d.itens.some((i) => i.agenciamento_id === livre));
  assert.ok(!d.itens.some((i) => i.agenciamento_id === ids[7]));
  assert.equal(d.trocas[0]?.origem, "automatico");
  assert.match(d.trocas[0]?.motivo ?? "", /Sem fotos verticais/);

  await db.query("UPDATE agenciamento_bonuses SET status='aprovada' WHERE id=$1", [bonusId]);
  assert.equal((await status(db, bonusId)).status, "aprovada");
  // aprovada fica congelada: desmarcar o checklist não mexe nos itens nem no status
  await db.query("UPDATE agenciamentos SET fotos_vertical=false WHERE id=$1", [ids[0]]);
  d = await detail(db, bonusId);
  assert.equal((await status(db, bonusId)).status, "aprovada");
  assert.equal(d.itens.length, 8);
  assert.equal(d.incompleta, true);
  assert.equal((await db.query("SELECT 1 FROM notified")).rows.length, 1);
});

test("troca manual: dono e admin podem; outro corretor, secretaria e perfil de consulta não", async (t) => {
  const db = await setup(t);
  const { bonusId, ids } = await salesBonus(db);
  await db.query("UPDATE agenciamentos SET fotos_vertical=false WHERE id=$1", [ids[7]]);
  // candidatos criados sem o gatilho preencher sozinho: só entram válidos depois
  const livre = await ag(db, { vertical: false, cordial: "1600" });
  const outroMes = await ag(db, { date: "2026-09-20", vertical: false, cordial: "1700" });
  const deOutro = await ag(db, { corretor: OUTRO });
  await db.exec("ALTER TABLE agenciamentos DISABLE TRIGGER agenciamentos_bonus_sync_trg");
  await db.query("UPDATE agenciamentos SET fotos_vertical=true WHERE id = ANY($1)", [[livre, outroMes]]);

  await as(db, OUTRO);
  await assert.rejects(swap(db, bonusId, ids[7]!, livre), /Somente o administrador ou o corretor dono/);
  await as(db, SECRETARIA);
  await assert.rejects(swap(db, bonusId, ids[7]!, livre), /Somente o administrador ou o corretor dono/);
  await db.query("INSERT INTO user_roles VALUES ($1,'atendimentos_viewer')", [OUTRO]);
  await as(db, OUTRO);
  await assert.rejects(swap(db, bonusId, ids[7]!, livre), /não tem permissão/);

  await as(db, DONO);
  await assert.rejects(swap(db, bonusId, ids[7]!, livre, " "), /Informe o motivo/);
  await assert.rejects(swap(db, bonusId, ids[7]!, ids[1]!), /já faz parte de outra bonificação ativa/);
  await assert.rejects(swap(db, bonusId, ids[7]!, deOutro), /pertence a outro corretor/);
  await assert.rejects(swap(db, bonusId, ids[7]!, outroMes), /outro mês/);
  await assert.rejects(swap(db, bonusId, livre, outroMes), /não faz parte desta bonificação/);
  // tirar um imóvel com placa por um sem placa deixaria 3 placas
  await assert.rejects(swap(db, bonusId, ids[0]!, livre), /menos de 4 imóveis com placa/);

  await swap(db, bonusId, ids[7]!, livre, "Fotos refeitas em outro imóvel");
  let d = await detail(db, bonusId);
  assert.equal(d.validos, 8);
  assert.equal(d.incompleta, false);
  assert.equal(d.trocas[0]?.origem, "troca_manual");
  assert.equal(d.trocas[0]?.motivo, "Fotos refeitas em outro imóvel");
  assert.equal(d.trocas[0]?.feito_por, "Felipe");

  await as(db, ADMIN);
  await swap(db, bonusId, ids[6]!, outroMes, "Captação lançada no mês errado");
  d = await detail(db, bonusId);
  assert.equal(d.validos, 8);
  assert.ok(d.itens.find((i) => i.agenciamento_id === outroMes)?.conta);

  await db.query("UPDATE agenciamento_bonuses SET status='paga' WHERE id=$1", [bonusId]);
  await assert.rejects(swap(db, bonusId, livre, ids[6]!), /bonificação pendente/);
  await db.query("UPDATE agenciamento_bonuses SET status='cancelada' WHERE id=$1", [bonusId]);
  await assert.rejects(swap(db, bonusId, livre, ids[6]!), /bonificação pendente/);
});

test("só o cancelamento automático reabre quando o ciclo volta a cumprir a regra, sem nova notificação", async (t) => {
  const db = await setup(t);
  const { bonusId, ids } = await salesBonus(db);
  await as(db, ADMIN);

  await db.query("UPDATE agenciamentos SET fotos_vertical=false WHERE id = ANY($1)", [ids]);
  assert.deepEqual(await status(db, bonusId), { status: "cancelada", cancelamento_origem: "automatico" });
  await db.query("UPDATE agenciamentos SET fotos_vertical=true WHERE id = ANY($1)", [ids]);
  assert.deepEqual(await status(db, bonusId), { status: "pendente", cancelamento_origem: null });
  assert.equal((await detail(db, bonusId)).validos, 8);
  assert.equal((await db.query("SELECT 1 FROM notified")).rows.length, 1);

  await db.query("UPDATE agenciamento_bonuses SET status='cancelada' WHERE id=$1", [bonusId]);
  assert.deepEqual(await status(db, bonusId), { status: "cancelada", cancelamento_origem: "manual" });
  assert.equal((await db.query("SELECT 1 FROM agenciamento_bonus_items WHERE ativo")).rows.length, 0);
  await db.query("UPDATE agenciamentos SET bairro='Centro' WHERE id = ANY($1)", [ids]);
  assert.equal((await status(db, bonusId)).status, "cancelada");
  assert.equal((await db.query("SELECT 1 FROM agenciamento_bonuses")).rows.length, 1);

  // reabertura feita pelo admin volta a vincular os imóveis
  await db.query("UPDATE agenciamento_bonuses SET status='pendente' WHERE id=$1", [bonusId]);
  assert.equal((await detail(db, bonusId)).validos, 8);
});

test("backfill vincula as bonificações existentes e reabre a cancelada que voltou a cumprir a regra", async (t) => {
  const paga1 = randomUUID();
  const paga2 = randomUUID();
  const cancelada = randomUUID();
  const aluguel1 = randomUUID();
  const aluguel2 = randomUUID();
  const db = await setup(t, async (seed) => {
    // 07/2026: 17 válidos, 8 placas -> dois níveis pagos; 10/2026: 8 válidos, 5 placas, cancelada
    for (let i = 0; i < 17; i++) await ag(seed, { date: `2026-07-${String(i + 1).padStart(2, "0")}`, placa: i >= 9 });
    for (let i = 0; i < 8; i++) await ag(seed, { date: "2026-10-10", placa: i < 5 });
    for (let i = 0; i < 23; i++) await ag(seed, { finalidade: "aluguel", date: `2026-08-${String(i + 1).padStart(2, "0")}` });
    await seed.query(
      `INSERT INTO agenciamento_bonuses(id, corretor_id, categoria, periodo_ref, nivel, status) VALUES
        ($1,$6,'venda','2026-07-01',1,'paga'),($2,$6,'venda','2026-07-01',2,'paga'),
        ($3,$6,'venda','2026-10-01',1,'cancelada'),($4,$6,'aluguel',NULL,1,'paga'),($5,$6,'aluguel',NULL,2,'aprovada')`,
      [paga1, paga2, cancelada, aluguel1, aluguel2, DONO],
    );
  });
  await as(db, ADMIN);

  for (const id of [paga1, paga2]) {
    const d = await detail(db, id);
    assert.equal(d.validos, 8);
    assert.ok(d.placas_validas >= 4);
    assert.equal(d.incompleta, false);
  }
  const a1 = await detail(db, aluguel1);
  const a2 = await detail(db, aluguel2);
  assert.equal(a1.validos, 10);
  assert.equal(a2.validos, 10);
  const dates = await db.query<{ d: string }>(
    `SELECT max(a.data_agenciamento)::text d FROM agenciamento_bonus_items i JOIN agenciamentos a ON a.id=i.agenciamento_id WHERE i.bonus_id=$1`,
    [aluguel1],
  );
  assert.equal(dates.rows[0]!.d, "2026-08-10");

  assert.deepEqual(await status(db, cancelada), { status: "pendente", cancelamento_origem: null });
  const c = await detail(db, cancelada);
  assert.equal(c.validos, 8);
  assert.equal(c.placas_validas, 5);
  assert.equal((await db.query("SELECT 1 FROM notified")).rows.length, 0);
  assert.equal((await db.query("SELECT 1 FROM agenciamento_bonuses")).rows.length, 5);
  const dup = await db.query(
    "SELECT agenciamento_id FROM agenciamento_bonus_items WHERE ativo GROUP BY 1 HAVING count(*) > 1",
  );
  assert.equal(dup.rows.length, 0);
});
