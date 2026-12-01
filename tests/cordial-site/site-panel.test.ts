import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { morarDatabase } from "../morar-site/database";
import { searchParams, settingsSchema } from "../../src/lib/cordial-site/contract";
import {
  preferredSiteOrder,
  requestedSiteSearch,
} from "../../src/lib/cordial-site/search-settings";

const owner = "00000000-0000-4000-8000-000000000001";
const channels = ["cordial", "morar"] as const;
type Channel = (typeof channels)[number];

test("direct searches use the brand default and share an explicit visitor sort across pages", () => {
  const settings = settingsSchema.parse({ searchDefaultOrder: "codigo_asc" });
  assert.equal(
    preferredSiteOrder(requestedSiteSearch({ finalidade: "venda" }).ordem, settings),
    "codigo_asc",
  );
  const explicit = requestedSiteSearch({
    finalidade: "aluguel",
    ordem: "recentes",
    pagina: "2",
    bairro: "Centro",
  });
  assert.equal(preferredSiteOrder(explicit.ordem, settings), "recentes");
  assert.deepEqual(
    requestedSiteSearch(Object.fromEntries(new URLSearchParams(searchParams(explicit)))),
    explicit,
  );
  assert.deepEqual(settingsSchema.parse({}).visibility, {
    home: {
      featured: true,
      districts: true,
      more: true,
      recent: true,
      banners: true,
      contact: true,
    },
    results: { reference: true, characteristics: true },
    detail: { dimensions: true, description: true, features: true, contact: true },
  });
});

test("brand search ranks the full catalog and panel publication is isolated, audited and revision-safe", async () => {
  const db = await morarDatabase();
  try {
    // The older site fixture predates these two deny-dominant accounts.
    await db.exec(`
      CREATE FUNCTION public.is_meta_reviewer() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
      CREATE FUNCTION public.is_atendimentos_viewer() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
    `);
    await db.exec(
      await readFile(
        new URL("../../drizzle/migrations/0127_administrative_site_settings.sql", import.meta.url),
        "utf8",
      ),
    );
    const settings = async (brand: Channel) =>
      (
        await db.query<{ content: Record<string, unknown>; revision: string }>(
          `SELECT content, updated_at::text AS revision FROM ${brand}_site_settings WHERE id`,
        )
      ).rows[0];
    const publish = async (brand: Channel, revision: string, content: unknown) =>
      (
        await db.query<{ data: { conflict: boolean } }>(
          "SELECT public.site_panel_publish($1,$2::timestamptz,$3::jsonb) AS data",
          [brand, revision, JSON.stringify(content)],
        )
      ).rows[0].data;

    let pinned = "";
    let pinnedProperty = "";
    for (const operation of ["venda", "aluguel"] as const) {
      const fixtures = [
        "2",
        "0002",
        "10",
        ...Array.from({ length: 10 }, (_, n) => String(n + 11)),
        "100",
        "101",
      ].map((ref, index) => ({
        ref,
        index,
        price:
          index >= 13
            ? null
            : (1 + Math.floor(index / 2)) * (operation === "venda" ? 100_000 : 500),
      }));
      const prefix = (brand: Channel) => (brand === "cordial" ? "CORDIAL" : "MORAR");
      const code = (brand: Channel, ref: string) => `${prefix(brand)}-${operation}-${ref}`;
      for (const row of fixtures) {
        const id = crypto.randomUUID();
        await db.query(
          `
          INSERT INTO properties(id,carteira,codigo_cordial,codigo_morar,operacao,tipo,valor,valor_modo,created_at,logradouro,numero,bairro,cidade)
          VALUES($1,'ambas',$2,$3,$4,'Casa',$5,$6,date '2023-01-01'+$7::integer,'Rua dos Testes','7','Centro','Santa Rosa')
        `,
          [
            id,
            code("cordial", row.ref),
            code("morar", row.ref),
            operation,
            row.price,
            row.price === null ? "consulte" : "fixo",
            row.index,
          ],
        );
        if (operation === "venda" && row.index === 0) {
          pinnedProperty = id;
          await db.query(
            `
            INSERT INTO property_images(property_id,storage_path,position,is_cover,processing_status)
            VALUES($1,'test/cover.jpg',0,true,'legacy')
          `,
            [id],
          );
        }
        for (const brand of channels) {
          const publicId = (
            await db.query<{ id: string }>(
              `SELECT ${brand}_site_review($1,true,true,true,true,true,true) AS id`,
              [id],
            )
          ).rows[0].id;
          if (brand === "morar" && id === pinnedProperty) pinned = publicId;
        }
      }
      for (const brand of channels) {
        for (const order of ["preco_asc", "preco_desc", "codigo_asc", "codigo_desc"] as const) {
          const firstAndSecond: { reference: string; price: number | null }[] = [];
          for (const page of [1, 2]) {
            const { rows } = await db.query<{
              data: { items: typeof firstAndSecond; total: number };
            }>(`SELECT ${brand}_site_search($1::jsonb) AS data`, [
              JSON.stringify({
                finalidade: operation,
                cidade: "Santa Rosa",
                ordem: order,
                pagina: page,
              }),
            ]);
            assert.equal(rows[0].data.total, 15);
            assert.equal(rows[0].data.items.length, page === 1 ? 12 : 3);
            firstAndSecond.push(...rows[0].data.items);
          }
          const sign = order.endsWith("_asc") ? 1 : -1;
          const expected = fixtures.toSorted((a, b) => {
            if (order.startsWith("codigo"))
              return sign * (Number(a.ref) - Number(b.ref)) || b.index - a.index;
            if (a.price === null || b.price === null)
              return Number(a.price === null) - Number(b.price === null) || b.index - a.index;
            return sign * (a.price - b.price) || b.index - a.index;
          });
          assert.deepEqual(
            firstAndSecond.map((row) => row.reference),
            expected.map((row) => code(brand, row.ref)),
          );
          assert.deepEqual(
            firstAndSecond.map((row) => row.price),
            expected.map((row) => row.price),
          );
        }
      }
    }

    const cordial = await settings("cordial");
    const morar = await settings("morar");
    const lookup = async (brand: Channel, term: string, ids: string[] = []) =>
      (
        await db.query<{ result: { id: string; address: { street?: string } } }>(
          "SELECT public.site_panel_find_properties($1,$2,$3::uuid[]) AS result",
          [brand, term, ids],
        )
      ).rows.map((row) => row.result);
    assert.equal((await lookup("morar", "MORAR-venda-2"))[0]?.id, pinned);
    assert.equal((await lookup("morar", "Rua dos Testes 7"))[0]?.id, pinned);
    assert.equal((await lookup("morar", "Centro"))[0]?.id, pinned);
    assert.deepEqual(await lookup("cordial", "", [pinned]), []);
    await assert.rejects(
      publish("cordial", cordial.revision, { featuredPropertyIds: [pinned] }),
      /capa publicada nesta marca/,
    );
    assert.equal(
      (
        await publish("morar", morar.revision, {
          searchDefaultOrder: "preco_asc",
          featuredMode: "editorial",
          featuredPropertyIds: [null, pinned],
        })
      ).conflict,
      false,
    );
    assert.deepEqual(await settings("cordial"), cordial);
    assert.equal(
      (await publish("morar", morar.revision, { searchDefaultOrder: "preco_desc" })).conflict,
      true,
    );
    assert.equal((await settings("morar")).content.searchDefaultOrder, "preco_asc");

    assert.equal(
      (await publish("cordial", cordial.revision, { visibility: { home: { districts: false } } }))
        .conflict,
      false,
    );
    assert.equal((await settings("morar")).content.visibility, undefined);
    const audited = await db.query<{
      actor: string;
      after_value: { content: { searchDefaultOrder: string } };
    }>(
      "SELECT actor,after_value FROM morar_site_audit WHERE entity='morar_site_settings' ORDER BY id DESC LIMIT 1",
    );
    assert.equal(audited.rows[0]?.actor, owner);
    assert.equal(audited.rows[0]?.after_value.content.searchDefaultOrder, "preco_asc");

    await db.query("SELECT morar_site_review($1,false,false,false,false,false,false)", [
      pinnedProperty,
    ]);
    assert.deepEqual(await lookup("morar", "", [pinned]), []);
    assert.deepEqual((await settings("morar")).content.featuredPropertyIds, [null, pinned]);

    await db.exec("SET request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';");
    await assert.rejects(lookup("morar", "Centro"), /Acesso restrito/);
    await assert.rejects(
      publish("morar", (await settings("morar")).revision, { searchDefaultOrder: "preco_desc" }),
      /Acesso restrito/,
    );
  } finally {
    await db.close();
  }
});
