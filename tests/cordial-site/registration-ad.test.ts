import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import type { PGlite } from "@electric-sql/pglite";
import { morarDatabase } from "../morar-site/database";
import {
  adBody,
  canonicalAd,
  emptyAdExtras,
  publicAdFacts,
  type AdApprovalReceipt,
} from "../../src/lib/imoveis/registration-ad";

const admin = "00000000-0000-4000-8000-000000000001";
const broker = "00000000-0000-4000-8000-000000000002";
const street = "Rua Privada do Cadastro";
const settings = {
  operacao: "venda",
  tipo: "Apartamento",
  bairro: "Centro",
  cidade: "Santa Rosa",
  dormitorios: 3,
  suites: 1,
  areaPrincipal: 140,
  areaTipo: "Privativa",
  valor: 795000,
  valorModo: "fixo",
} as const;
const facts = publicAdFacts(settings, emptyAdExtras);
const body = adBody(facts) + `\n\nApartamento na ${street}, 1791. Consulte a equipe.`;
const canonical = canonicalAd(body, facts);
const draft = { values: settings, text: { body, extras: emptyAdExtras, source: "manual" } };

/** Convite por marca do modelo oficial; antes de entrar no journal vem de AD_MIGRATION_SQL. */
const AD_BRAND_INVITE_MIGRATION = "0162_property_ad_brand_invite";
let db: PGlite;
const migration = (name: string) =>
  name === AD_BRAND_INVITE_MIGRATION && process.env["AD_MIGRATION_SQL"]
    ? readFile(process.env["AD_MIGRATION_SQL"], "utf8")
    : readFile(new URL(`../../drizzle/migrations/${name}.sql`, import.meta.url), "utf8");

before(async () => {
  db = await morarDatabase();
  await db.exec(`
    CREATE ROLE public_bot_owner;
    CREATE FUNCTION public.is_meta_reviewer() RETURNS boolean LANGUAGE sql AS $$ SELECT public.has_role(auth.uid(),'meta_reviewer') $$;
    CREATE FUNCTION public.is_atendimentos_viewer() RETURNS boolean LANGUAGE sql AS $$ SELECT public.has_role(auth.uid(),'atendimentos_viewer') $$;
    ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS registration_completed_at timestamptz,
      ADD COLUMN IF NOT EXISTS created_by uuid, ADD COLUMN last_user_edit_at timestamptz;
    ALTER TABLE public.cordial_site_publications ADD COLUMN IF NOT EXISTS decision_source text,
      ADD COLUMN admin_release_at timestamptz;
    ALTER TABLE public.morar_site_publications ADD COLUMN admin_release_at timestamptz;
    INSERT INTO public.user_roles VALUES ('${broker}', 'corretor');
    GRANT SELECT ON public.user_agencies TO service_role;
  `);
  await db.exec(await migration("0070_cordial_site_owned_decision"));
  await db.exec(
    (await migration("0080_owned_auto_publish_dispatch")).split(
      "CREATE OR REPLACE FUNCTION public.cordial_site_sync_property",
    )[0],
  );
  await db.exec(
    (await migration("0086_publish_without_signed_authorization")).split(
      "CREATE OR REPLACE VIEW",
    )[0],
  );
  const morarRequest = "CREATE OR REPLACE FUNCTION public.morar_site_request_publication";
  const photoMigration = await migration("0125_owned_photo_publication");
  await db.exec(photoMigration.slice(photoMigration.indexOf(morarRequest)));
  await db.exec(`
    CREATE TYPE public.imobi_provider AS ENUM ('cordial','morar');
    ALTER TABLE public.properties ADD COLUMN gallery_revision integer DEFAULT 1;
    ALTER TABLE public.property_provider_publications
      ADD COLUMN media_dirty_revision integer, ADD COLUMN media_dirty_at timestamptz,
      ADD COLUMN media_recovery_next_at timestamptz, ADD COLUMN last_error_category text,
      ADD UNIQUE(property_id,provider);
    ALTER TABLE public.property_sync_jobs ADD COLUMN attempts integer DEFAULT 0,
      ADD COLUMN updated_at timestamptz, ADD COLUMN superseded_by uuid;
  `);
  const queueDefinition = await readFile(
    new URL(
      "../../supabase/migrations/20260923020116_b7633e28-8e93-47ae-a719-a7d264e93d5f.sql",
      import.meta.url,
    ),
    "utf8",
  );
  await db.exec(
    queueDefinition.slice(
      queueDefinition.indexOf("CREATE OR REPLACE FUNCTION public.property_publication_request"),
      queueDefinition.indexOf("REVOKE ALL ON FUNCTION public.property_publication_request"),
    ),
  );
  await db.exec(await migration("0152_property_registration_ad"));
  await db.exec(await migration(AD_BRAND_INVITE_MIGRATION));
});
after(async () => db?.close());

async function property() {
  const id = randomUUID();
  await db.query(
    `INSERT INTO properties(id,source,created_by,corretor_id,operacao,tipo,valor,autorizacao,
    is_draft,logradouro,numero,exibir_endereco_site)
    VALUES($1,'gestao_cordial',$2,$2,'venda','Apartamento',795000,true,true,$3,'1791','nao')`,
    [id, broker, street],
  );
  await db.query(
    `INSERT INTO property_images(property_id,storage_path,processed_storage_path,processing_status,watermark_variant)
    VALUES($1,'qa/original.jpg','qa/processed.jpg','ready','morar-cordial')`,
    [id],
  );
  return id;
}

type Saved = { propertyRevision: number; version: number; approval: AdApprovalReceipt };
async function save(
  id: string,
  revision: number,
  version: number,
  targets?: string[],
  key = "reviewed",
) {
  const approval = targets ? { key, targets, integration: "own", text: canonical } : null;
  const payload = targets
    ? { descricao_imovel: canonical, registration_ad: true, publish_targets: targets }
    : null;
  return (
    await db.query<{ data: Saved }>(
      "SELECT property_registration_ad_save($1,$2,$3,$4,$5,$6,$7,NULL) AS data",
      [id, broker, revision, version, { ...draft, targets: targets ?? [] }, approval, payload],
    )
  ).rows[0]!.data;
}

async function request(id: string, saved: Saved, actor = broker) {
  return (
    await db.query<{ data: Saved }>(
      "SELECT property_registration_ad_request($1,$2,$3,$4) AS data",
      [id, actor, saved.version, saved.approval.id],
    )
  ).rows[0]!.data;
}

async function complete(id: string, saved: Saved) {
  return (
    await db.query<{ ok: boolean }>("SELECT property_registration_ad_complete($1,$2,$3,$4) AS ok", [
      id,
      broker,
      saved.version,
      saved.approval.id,
    ])
  ).rows[0]!.ok;
}

test("salvar rascunho é privado; carregar preserva a edição e outra aba não pode substituir a revisão", async () => {
  const id = await property();
  const saved = await save(id, 1, 0);
  assert.equal(saved.version, 1);
  const row = (
    await db.query<{ draft: { text: { body: string } } }>(
      "SELECT draft FROM property_registration_ads WHERE property_id=$1",
      [id],
    )
  ).rows[0]!;
  assert.equal(row.draft.text.body, body);
  assert.deepEqual(
    (await db.query("SELECT descricao_imovel,revision FROM properties WHERE id=$1", [id])).rows[0],
    { descricao_imovel: null, revision: 1 },
  );
  assert.equal(
    (await db.query("SELECT 1 FROM property_sync_jobs WHERE property_id=$1", [id])).rows.length,
    0,
  );
  await assert.rejects(save(id, 1, 0, ["morar"]), /mudou em outra tela/);
  await db.exec("SET ROLE authenticated");
  try {
    await assert.rejects(db.query("SELECT * FROM property_registration_ads"), /permission denied/);
  } finally {
    await db.exec("RESET ROLE");
  }
});

test("publicação parcial mantém a aprovação, repete apenas a marca com falha e conserva public_id", async () => {
  await db.query("INSERT INTO user_agencies VALUES($1,'cordial') ON CONFLICT DO NOTHING", [broker]);
  const id = await property();
  const approved = await save(id, 1, 0, ["cordial", "morar"]);
  assert.equal(approved.approval.by, broker);
  assert.equal(approved.approval.text, canonical);
  assert.equal(
    (await db.query("SELECT * FROM cordial_site_publications WHERE property_id=$1", [id])).rows
      .length,
    0,
  );
  const first = await request(id, approved);
  assert.deepEqual(
    first.approval.sends.map(({ brand, accepted }) => [brand, accepted]),
    [
      ["cordial", true],
      ["morar", false],
    ],
  );
  assert.equal(await complete(id, first), false);
  const cordial =
    "SELECT public_id, decision_at FROM cordial_site_publications WHERE property_id=$1";
  const original = (await db.query(cordial, [id])).rows[0];
  await db.query("INSERT INTO user_agencies VALUES($1,'morar') ON CONFLICT DO NOTHING", [broker]);
  const secondApproval = await save(id, first.propertyRevision, first.version, [
    "cordial",
    "morar",
  ]);
  assert.equal(secondApproval.approval.id, approved.approval.id);
  assert.equal(secondApproval.propertyRevision, first.propertyRevision);
  const sent = await request(id, secondApproval);
  assert.ok(sent.approval.sends.every((channel) => channel.accepted));
  assert.deepEqual((await db.query(cordial, [id])).rows[0], original);
  assert.equal(await complete(id, sent), true);
  assert.equal(
    (await db.query("SELECT 1 FROM property_sync_jobs WHERE property_id=$1", [id])).rows.length,
    0,
  );
});

test("prévia dos canais usa a descrição pública sancionada e filtra o endereço", async () => {
  const { rows } = await db.query<{
    data: { canonical: string; cordial: { description: string }; morar: { description: string } };
  }>("SELECT property_registration_ad_preview($1) AS data", [
    { descricao_imovel: canonical, logradouro: street, exibir_endereco_site: "nao" },
  ]);
  assert.match(
    rows[0]!.data.cordial.description,
    /\n\n📲 Entre em contato com a equipe da Cordial Imóveis e agende sua visita\.\n\n💰/,
  );
  assert.match(
    rows[0]!.data.morar.description,
    /\n\n📲 Entre em contato com a equipe da Morar Imóveis e agende sua visita\.\n\n💰/,
  );
  assert.match(rows[0]!.data.canonical, /📲 Entre em contato com a nossa equipe/);
  assert.doesNotMatch(rows[0]!.data.canonical, /Rua Privada|1791/);
  for (const channel of [rows[0]!.data.cordial, rows[0]!.data.morar]) {
    assert.doesNotMatch(channel.description, /Rua Privada|1791/);
    assert.match(channel.description, /Área privativa: 140 m²/);
    assert.match(channel.description, /⚠️ As informações, características, valores/);
    assert.doesNotMatch(channel.description, /nossa equipe/);
  }
  // Anúncios aprovados antes do modelo oficial mantêm o convite antigo por marca.
  const legacy =
    "Casa à venda\n\nAgende uma visita com a nossa equipe.\n\nR$ 1,00\n\nConfirme os dados.";
  const old = await db.query<{ data: { cordial: { description: string }; morar: { description: string } } }>(
    "SELECT property_registration_ad_preview($1) AS data",
    [{ descricao_imovel: legacy, exibir_endereco_site: "sim" }],
  );
  assert.equal(
    old.rows[0]!.data.cordial.description,
    legacy.replace("Agende uma visita com a nossa equipe.", "Entre em contato com a Cordial Imóveis e agende sua visita."),
  );
  assert.equal(
    old.rows[0]!.data.morar.description,
    legacy.replace("Agende uma visita com a nossa equipe.", "Entre em contato com a Morar Imóveis e agende sua visita."),
  );
  // Both public eligible views consume the very same function as the preview.
  for (const brand of ["cordial", "morar"]) {
    const { rows: defs } = await db.query<{ def: string }>(
      "SELECT pg_get_viewdef($1::regclass) AS def",
      [`${brand}_site_eligible`],
    );
    assert.match(defs[0]!.def, new RegExp(`property_ad_description\\(p\\.\\*, '${brand}'`));
  }
});

test("decisão em só uma marca, aprovação desatualizada e retirada de um destino anterior", async () => {
  await db.query(
    "INSERT INTO user_agencies VALUES($1,'cordial'),($1,'morar') ON CONFLICT DO NOTHING",
    [broker],
  );
  const id = await property();
  const approved = await save(id, 1, 0, ["morar"]);
  await db.query("UPDATE properties SET valor = 820000 WHERE id=$1", [id]);
  await assert.rejects(request(id, approved), /aprovação ficou desatualizada/);
  const renewed = await save(
    id,
    approved.propertyRevision,
    approved.version,
    ["morar"],
    "changed-price",
  );
  const sent = await request(id, renewed);
  assert.deepEqual(
    sent.approval.sends.map((s) => s.brand),
    ["morar"],
  );
  assert.equal(
    (await db.query("SELECT 1 FROM cordial_site_publications WHERE property_id=$1", [id])).rows
      .length,
    0,
  );
  const replaced = await save(
    id,
    sent.propertyRevision,
    sent.version,
    ["cordial"],
    "changed-target",
  );
  assert.deepEqual(replaced.approval.pendingWithdrawals, ["morar"]);
  const final = await request(id, replaced);
  assert.deepEqual(
    final.approval.sends.map((s) => s.brand),
    ["cordial"],
  );
  assert.equal(
    (
      await db.query<{ state: string }>(
        "SELECT state FROM morar_site_publications WHERE property_id=$1",
        [id],
      )
    ).rows[0]!.state,
    "withdrawn",
  );
  assert.equal(await complete(id, final), true);
});

test("o teto de geração vale entre instâncias", async () => {
  for (let i = 0; i < 20; i++) {
    const { rows } = await db.query<{ ok: boolean }>("SELECT property_ad_ai_claim($1) AS ok", [
      admin,
    ]);
    assert.equal(rows[0]!.ok, true);
  }
  assert.equal(
    (await db.query<{ ok: boolean }>("SELECT property_ad_ai_claim($1) AS ok", [admin])).rows[0]!.ok,
    false,
  );
});

test("Imobi repete só o job falho com os bytes aprovados e respeita conflito terminal", async () => {
  const id = await property();
  const brandTargets = ["cordial", "morar"];
  const externalReference = "GC-" + id.replaceAll("-", "").slice(0, 12).toUpperCase();
  const imobi = {
    cordial: { description: "Versão Cordial<br />Confirme os dados.", highlights: "Área útil" },
    morar: { description: "Versão Morar<br />Confirme os dados.", highlights: "Área útil" },
  };
  const { rows } = await db.query<{ data: Saved }>(
    "SELECT property_registration_ad_save($1,$2,1,0,$3,$4,$5,$6) AS data",
    [
      id,
      broker,
      { ...draft, targets: brandTargets },
      { key: "imobi", targets: brandTargets, integration: "imobi", text: canonical },
      { descricao_imovel: canonical, registration_ad: true, publish_targets: brandTargets },
      imobi,
    ],
  );
  const approved = rows[0]!.data;
  const { rows: sentRows } = await db.query<{ data: Saved }>(
    "SELECT property_registration_ad_request($1,$2,$3,$4,$5) AS data",
    [id, admin, approved.version, approved.approval.id, externalReference],
  );
  const sent = sentRows[0]!.data;
  assert.ok(sent.approval.sends.every((s) => s.accepted));
  assert.equal(await complete(id, sent), true);
  const currentText = (
    await db.query<{ prose: Record<string, string> }>(
      "SELECT property_registration_ad_imobi_text($1,'morar',$2) AS prose",
      [id, sent.propertyRevision],
    )
  ).rows[0]!.prose;
  assert.deepEqual(currentText, imobi.morar);
  const jobs = async () =>
    (
      await db.query<{ id: string; status: string }>(
        "SELECT id,status FROM property_sync_jobs WHERE property_id=$1 ORDER BY provider",
        [id],
      )
    ).rows;
  // Model a terminal external validation failure after both queue receipts.
  await db.query(
    "UPDATE property_provider_publications SET status='error' WHERE property_id=$1 AND provider='morar'",
    [id],
  );
  await db.query(
    "UPDATE property_sync_jobs SET status='failed',last_error_category='conflict' WHERE property_id=$1 AND provider='morar'",
    [id],
  );
  const previous = await jobs();
  async function retry(revision: number) {
    return (
      await db.query<{ ok: boolean }>(
        "SELECT property_registration_ad_imobi_retry($1,$2,'morar',$3) AS ok",
        [id, admin, revision],
      )
    ).rows[0]!.ok;
  }
  assert.equal(await retry(sent.propertyRevision), false);
  await db.query(
    "UPDATE property_sync_jobs SET last_error_category='validation' WHERE property_id=$1 AND provider='morar'",
    [id],
  );
  assert.equal(await retry(sent.propertyRevision), true);
  assert.equal(await retry(sent.propertyRevision), false);
  assert.deepEqual(
    await jobs(),
    previous.map((job) => ({ ...job, status: "pending" })),
  );
  await db.query("UPDATE properties SET revision=revision+1 WHERE id=$1", [id]);
  await assert.rejects(retry(sent.propertyRevision), /versão aprovada/);
});
