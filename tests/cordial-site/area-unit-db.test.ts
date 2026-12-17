import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const migration = new URL(
  process.env["AREA_UNIT_MIGRATION"] ?? "../../drizzle/migrations/0160_property_area_units.sql",
  import.meta.url,
);

const brandFixture = (brand: string, areas: string) => `
CREATE TABLE public.${brand}_site_publications (property_id int PRIMARY KEY, public_id int NOT NULL, area_units_confirmed boolean NOT NULL DEFAULT false);
CREATE VIEW public.${brand}_site_eligible WITH (security_invoker=true) AS
  SELECT p.id AS property_id, s.public_id, ${areas},
    p.tipo AS caracteristicas
  FROM public.properties p JOIN public.${brand}_site_publications s ON s.property_id = p.id
  WHERE p.id > 0;
CREATE VIEW public.${brand}_site_documents WITH (security_invoker=true) AS
  SELECT e.property_id, e.area_util, e.area_total, e.area_construida, e.area_terreno,
    jsonb_build_object('id', e.public_id, 'areas', jsonb_build_object('util', e.area_util, 'total', e.area_total, 'construida', e.area_construida, 'terreno', e.area_terreno), 'photoCount', media.photo_count) AS document
  FROM public.${brand}_site_eligible e
    CROSS JOIN LATERAL (SELECT count(*) AS photo_count FROM public.properties m WHERE m.id = e.property_id) media;
INSERT INTO public.${brand}_site_publications(property_id, public_id) SELECT id, id + 100 FROM public.properties;
`;

/** Minimal stand-ins carrying the exact expressions the migration rewrites. */
const fixture = `
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE ROLE public_bot_owner;
CREATE SCHEMA property_catalog_internal; CREATE SCHEMA attendance_crm;
CREATE TABLE public.properties (id int PRIMARY KEY, tipo text, area_principal numeric, area_tipo text,
  area_total numeric, area_util numeric, area_construida numeric, area_terreno numeric, area_privativa numeric,
  area_privativa_unidade text, area_total_unidade text, area_terreno_unidade text, area_construida_unidade text);
INSERT INTO public.properties(id, area_principal, area_tipo, area_total, area_util, area_construida, area_terreno) VALUES
  (1, NULL, NULL, 1400, NULL, 180, NULL),
  (2, 25000, 'Terreno', NULL, NULL, NULL, NULL),
  (3, 90, NULL, NULL, NULL, NULL, NULL),
  (4, 62, 'Útil', NULL, NULL, NULL, NULL);
CREATE FUNCTION property_catalog_internal.owned_states(_id int) RETURNS TABLE(cordial_state text, morar_state text)
  LANGUAGE sql STABLE AS $$ SELECT NULL::text, NULL::text $$;
CREATE VIEW public.properties_catalog WITH (security_invoker=true) AS
  SELECT p.id, p.area_principal, p.area_tipo, p.area_total, p.area_privativa_unidade, p.area_total_unidade,
    p.area_terreno_unidade, p.area_construida_unidade, owned.cordial_state
  FROM public.properties p CROSS JOIN LATERAL property_catalog_internal.owned_states(p.id) owned(cordial_state, morar_state);
CREATE FUNCTION public.morar_site_area_m2(_value numeric, _unit text, _confirmed boolean) RETURNS numeric LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN lower(coalesce(_unit,'')) = 'ha' THEN _value*10000 WHEN _confirmed IS TRUE THEN _value END $$;
${brandFixture(
  "cordial",
  ["util", "total", "construida", "terreno"]
    .map((k) => `CASE WHEN s.area_units_confirmed THEN p.area_${k} ELSE NULL::numeric END AS area_${k}`)
    .join(", "),
)}
${brandFixture(
  "morar",
  `public.morar_site_area_m2(p.area_util, NULL::text, s.area_units_confirmed) AS area_util,
   public.morar_site_area_m2(p.area_total, p.area_total_unidade, s.area_units_confirmed) AS area_total,
   public.morar_site_area_m2(p.area_construida, p.area_construida_unidade, s.area_units_confirmed) AS area_construida,
   public.morar_site_area_m2(p.area_terreno, p.area_terreno_unidade, s.area_units_confirmed) AS area_terreno`,
)}
CREATE FUNCTION public.shared_selection_public(p_token text) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_agg(jsonb_build_object('parking', 1, 'area', p.area_principal, 'x', 1) ORDER BY p.id) FROM public.properties p $$;
CREATE FUNCTION public.property_history_fields() RETURNS TABLE(ord integer, col text, s text, sensitive boolean) LANGUAGE sql IMMUTABLE AS $$
  SELECT (row_number() OVER ())::int, c, s, s = 'dados_privados' FROM (VALUES
  ('area_terreno','caracteristicas'),('local_chave','dados_privados')
  ) v(c, s) $$;
CREATE FUNCTION public.property_registration_ad_content(p public.properties) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_object_agg(key, value) FROM jsonb_each(to_jsonb(p))
  WHERE key IN ('area_principal','area_total',
    'exibir_imovel','disponibilidade','publish_targets','registration_ad') $$;
CREATE FUNCTION attendance_crm.area_unit(p public.properties_catalog) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT 'm²'::text $$;
`;

type Row = { property_id: number; document: { areas: Record<string, number | null>; areaUnits: Record<string, string | null> } };
const documents = async (db: PGlite, brand: string) =>
  (await db.query<Row>(`SELECT property_id, document FROM public.${brand}_site_documents ORDER BY 1`)).rows;

async function migrated() {
  const db = new PGlite();
  await db.exec(fixture);
  const before = await db.query<{ content: unknown }>(
    "SELECT public.property_registration_ad_content(p) content FROM public.properties p ORDER BY id",
  );
  await db.exec(await readFile(migration, "utf8"));
  return { db, before: before.rows };
}

test("a área chega aos dois sites em m², sem conferência manual e com a unidade de exibição", async () => {
  const { db } = await migrated();
  await db.exec(`
    UPDATE public.properties SET area_terreno = 25000, area_terreno_unidade = 'ha', area_construida_unidade = 'm2' WHERE id = 1;
    UPDATE public.properties SET area_principal_unidade = 'ha' WHERE id = 2;`);
  for (const brand of ["cordial", "morar"]) {
    const [both, onlyMain, untyped, typed] = await documents(db, brand);
    assert.deepEqual(both?.document.areas, { util: null, total: 1400, construida: 180, terreno: 25000 }, brand);
    assert.deepEqual(both?.document.areaUnits, { util: null, total: "m2", construida: "m2", terreno: "ha" }, brand);
    // Só a área principal: vai para o campo do "Tipo de área", sem multiplicar de novo.
    assert.deepEqual(onlyMain?.document.areas, { util: null, total: null, construida: null, terreno: 25000 }, brand);
    assert.equal(onlyMain?.document.areaUnits.terreno, "ha", brand);
    assert.equal(untyped?.document.areas["total"], 90, brand);
    assert.equal(typed?.document.areas["util"], 62, brand);
  }
  const largest = await db.query<{ property_id: number }>(
    "SELECT property_id FROM public.morar_site_eligible WHERE area_terreno >= 20000 ORDER BY area_terreno DESC",
  );
  assert.deepEqual(largest.rows.map((r) => r.property_id), [1, 2], "filtro e ordenação comparam m²");
});

test("catálogo, seleção, histórico, atendimentos e anúncio conhecem a unidade", async () => {
  const { db, before } = await migrated();
  const after = await db.query<{ content: unknown }>(
    "SELECT public.property_registration_ad_content(p) content FROM public.properties p ORDER BY id",
  );
  assert.deepEqual(after.rows, before, "anúncios já aprovados continuam válidos");
  await db.exec("UPDATE public.properties SET area_principal_unidade = 'ha' WHERE id = 2");
  const ad = await db.query<{ content: Record<string, unknown> }>(
    "SELECT public.property_registration_ad_content(p) content FROM public.properties p WHERE id = 2",
  );
  assert.equal(ad.rows[0]?.content["area_principal_unidade"], "ha");
  const selection = await db.query<{ items: Array<{ area: number; areaUnit: string }> }>(
    "SELECT public.shared_selection_public('t') items",
  );
  assert.deepEqual(selection.rows[0]?.items.map((i) => i.areaUnit), ["m2", "ha", "m2", "m2"]);
  const units = await db.query<{ id: number; unit: string; stored: string | null }>(
    "SELECT c.id, attendance_crm.area_unit(c) unit, c.area_principal_unidade stored FROM public.properties_catalog c ORDER BY 1",
  );
  assert.deepEqual(units.rows.map((r) => r.unit), ["m²", "ha", "m²", "m²"]);
  const history = await db.query<{ col: string; ord: number }>(
    "SELECT col, ord FROM public.property_history_fields() ORDER BY ord",
  );
  assert.deepEqual(history.rows.slice(0, 2).map((r) => r.col), ["area_terreno", "local_chave"]);
  assert.equal(history.rows.length, 8);
  await assert.rejects(db.exec("UPDATE public.properties SET area_util_unidade = 'acre' WHERE id = 1"), /check/i);
  await assert.rejects(db.exec("UPDATE public.properties SET area_terreno_unidade = 'm²' WHERE id = 1"), /check/i);
  const acl = await db.query<{ ok: boolean }>(
    `SELECT bool_and(NOT has_function_privilege('anon', p.oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
       AND has_function_privilege('service_role', p.oid, 'EXECUTE') AND has_function_privilege('public_bot_owner', p.oid, 'EXECUTE')) ok
     FROM pg_proc p WHERE p.proname IN ('site_area_slot','site_area_value','site_area_unit')`,
  );
  assert.equal(acl.rows[0]?.ok, true);
});

test("a migração falha se uma visão não tiver o formato esperado", async () => {
  const db = new PGlite();
  await db.exec(fixture.replace("'areas', jsonb_build_object('util', e.area_util,", "'areas', jsonb_build_object('util', NULL::numeric,"));
  await assert.rejects(db.exec(await readFile(migration, "utf8")), /formato inesperado/);
});
