import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { morarDatabase } from "../morar-site/database";

test("both site catalogs paginate by the original registration date, even after republication", async () => {
  const db = await morarDatabase();
  try {
    await db.exec(
      await readFile(
        new URL(
          "../../drizzle/migrations/0126_property_catalog_registration_order.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    const fixtures = Array.from({ length: 14 }, (_, index) => ({
      id: randomUUID(),
      date: `2023-06-${String(index + 1).padStart(2, "0")}`,
      price: index + 100,
    }));
    for (const f of fixtures) {
      await db.query(
        `INSERT INTO properties(id,carteira,codigo_cordial,codigo_morar,operacao,tipo,valor,created_at)
        VALUES($1,'ambas',$1::uuid::text,$1::uuid::text,'venda','Casa',$2,$3::timestamptz)`,
        [f.id, f.price, f.date],
      );
      for (const brand of ["cordial", "morar"]) {
        await db.query(`SELECT ${brand}_site_review($1,true,true,true,true,true,true)`, [f.id]);
        await db.query(
          `UPDATE ${brand}_site_publications SET published_at=now()-($2::integer * interval '1 day')
           WHERE property_id=$1`,
          [f.id, f.price],
        );
      }
    }
    for (const brand of ["cordial", "morar"]) {
      const page = async (pagina: number, ordem = "recentes") =>
        (
          await db.query<{ data: { items: { price: number }[]; total: number } }>(
            `SELECT ${brand}_site_search($1::jsonb) AS data`,
            [JSON.stringify({ pagina, ordem })],
          )
        ).rows[0].data;
      const [first, second, cheapest] = await Promise.all([page(1), page(2), page(1, "preco_asc")]);
      assert.equal(first.total, 14);
      assert.deepEqual(
        [...first.items, ...second.items].map((i) => i.price),
        fixtures.toReversed().map((f) => f.price),
      );
      assert.deepEqual(
        cheapest.items.map((i) => i.price),
        fixtures.slice(0, 12).map((f) => f.price),
      );
    }
  } finally {
    await db.close();
  }
});
