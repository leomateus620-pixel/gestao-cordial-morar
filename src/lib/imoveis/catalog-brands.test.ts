import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("properties_catalog usa publicação própria por ID e marca, respeitando a carteira e a RLS", async () => {
  const db = new PGlite();
  const migration = (file: string) =>
    readFile(new URL(`../../../drizzle/migrations/${file}.sql`, import.meta.url), "utf8");
  try {
    const previousView = await migration("0092_catalog_situacao_rank");
    const baseProjection = previousView.match(/ SELECT ([\s\S]+?)\n    COALESCE/)?.[1];
    assert.ok(baseProjection);
    const types: Record<string, string> = {
      id: "uuid PRIMARY KEY DEFAULT gen_random_uuid()",
      is_draft: "boolean",
      exibir_imovel: "boolean",
      archived_at: "timestamptz",
      created_at: "timestamptz",
    };
    const columns = baseProjection
      .split(",")
      .map((column) => column.trim())
      .filter(Boolean);
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
      CREATE TABLE public.properties(
        ${columns.map((column) => `${column} ${types[column] ?? "text"}`).join(",")},
        codigo_cordial text, codigo_morar text, recent_sort_at timestamptz,
        visible boolean NOT NULL DEFAULT true
      );
      CREATE TABLE public.property_provider_publications(property_id uuid, provider text, status text);
      CREATE TABLE public.cordial_site_publications(property_id uuid PRIMARY KEY, state text NOT NULL);
      CREATE TABLE public.morar_site_publications(property_id uuid PRIMARY KEY, state text NOT NULL);
      ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
      CREATE POLICY visible_properties ON public.properties FOR SELECT TO authenticated USING (visible);
      ALTER TABLE public.cordial_site_publications ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.morar_site_publications ENABLE ROW LEVEL SECURITY;
      GRANT SELECT ON public.properties, public.property_provider_publications,
        public.cordial_site_publications, public.morar_site_publications TO authenticated;
    `);
    await db.exec(previousView);
    await db.exec("GRANT SELECT ON properties_catalog TO authenticated");
    await db.exec(`
      INSERT INTO properties(id,carteira,operacao,tipo,codigo_cordial,codigo_morar,created_at,visible,archived_at,disponibilidade) VALUES
        ('00000000-0000-0000-0000-000000000001','cordial','aluguel','Casa','1455','3451','2026-12-01',true,null,null),
        ('00000000-0000-0000-0000-000000000002','morar','aluguel','Casa',null,'3301','2026-12-01',true,null,null),
        ('00000000-0000-0000-0000-000000000003','cordial','aluguel','Casa','1900',null,'2026-11-30',true,null,null),
        ('00000000-0000-0000-0000-000000000004','cordial','venda','Apartamento','1873','3821','2026-12-02',true,null,null),
        ('00000000-0000-0000-0000-000000000005','cordial','venda','Apartamento','1450','3450','2026-12-03',false,null,null),
        ('00000000-0000-0000-0000-000000000006','cordial','aluguel','Casa','1880',null,'2026-11-25',true,'2026-11-26',null),
        ('00000000-0000-0000-0000-000000000007','cordial','aluguel','Casa','1881',null,'2026-11-25',true,null,'não'),
        ('00000000-0000-0000-0000-000000000008','ambas','venda','Apartamento','2222','3333','2026-12-01',true,null,null);
      INSERT INTO property_provider_publications VALUES
        ('00000000-0000-0000-0000-000000000001','cordial','pending'),
        ('00000000-0000-0000-0000-000000000003','morar','published');
      INSERT INTO cordial_site_publications SELECT id,'published' FROM properties WHERE right(id::text, 1) IN ('1','4','5');
      INSERT INTO morar_site_publications
        SELECT id,CASE WHEN right(id::text, 1)='4' THEN 'draft' ELSE 'published' END
        FROM properties WHERE right(id::text, 1) IN ('1','2','4','5');
    `);
    const ids = async (predicate: string, limit = 100, offset = 0) =>
      (
        await db.query<{ id: string; total: number }>(
          `SELECT right(id::text,1) AS id, count(*) OVER ()::int AS total
        FROM properties_catalog WHERE ${predicate}
        ORDER BY created_at DESC,id ASC LIMIT $1 OFFSET $2`,
          [limit, offset],
        )
      ).rows;
    const rentals = "operacao='aluguel' AND tipo='Casa' AND situacao_rank=0";
    const sales = "operacao='venda' AND tipo='Apartamento' AND situacao_rank=0";
    const cordial = "providers @> ARRAY['cordial']";
    const morar = "providers @> ARRAY['morar']";
    const both = "providers @> ARRAY['cordial','morar']";

    await db.exec("SET ROLE authenticated");
    assert.deepEqual(
      (await ids(`${rentals} AND ${morar}`)).map((row) => row.id),
      ["2", "3"],
    );
    await db.exec("RESET ROLE");
    await db.exec(await migration("0131_catalog_owned_brand_projection"));
    await db.exec("SET ROLE authenticated");

    const pages = async (predicate: string) => (await ids(predicate)).map((row) => row.id);
    assert.deepEqual(await pages(`${rentals} AND ${cordial}`), ["1", "3"]);
    assert.deepEqual(await pages(`${rentals} AND ${morar}`), ["1", "2"]);
    assert.deepEqual(await pages(`${rentals} AND ${both}`), ["1"]);
    assert.deepEqual(await pages(rentals), ["1", "2", "3"]);
    assert.deepEqual(await ids(`${rentals} AND ${morar}`, 1), [{ id: "1", total: 2 }]);
    assert.deepEqual(await ids(`${rentals} AND ${morar}`, 1, 1), [{ id: "2", total: 2 }]);

    assert.deepEqual(
      await pages(`${sales} AND ${cordial} AND cordial_publication_state='published'`),
      ["4"],
    );
    assert.deepEqual(
      await pages(`${sales} AND ${morar} AND morar_publication_state='published'`),
      [],
    );
    assert.deepEqual(await pages(`${sales} AND ${both}`), ["8"]);
    assert.deepEqual(
      await pages(
        `${sales} AND ${both} AND cordial_publication_state='published' AND morar_publication_state='published'`,
      ),
      [],
    );
    assert.deepEqual(await pages(`${sales} AND publication_statuses @> ARRAY['published']`), ["4"]);
    assert.deepEqual(await pages("codigo_morar='3821'"), ["4"]);
    assert.deepEqual(await pages("codigo_morar='1455'"), []);
    assert.deepEqual(await pages("codigo_cordial='1455'"), ["1"]);
    assert.deepEqual(await pages("situacao_rank=2"), ["6"]);
    assert.deepEqual(await pages("situacao_rank=1"), ["7"]);
    assert.deepEqual((await db.query("SELECT * FROM cordial_site_publications")).rows, []);
    await assert.rejects(
      db.query("SELECT * FROM property_catalog_internal.owned_states(gen_random_uuid())"),
      /permission denied/,
    );

    await db.exec("RESET ROLE");
    await db.exec("UPDATE morar_site_publications SET state='published' WHERE state='draft'");
    await db.exec("SET ROLE authenticated");
    assert.deepEqual(await pages(`${sales} AND ${morar} AND morar_publication_state='published'`), [
      "4",
    ]);
  } finally {
    await db.close();
  }
});
