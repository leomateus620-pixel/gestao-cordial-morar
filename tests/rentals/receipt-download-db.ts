// Isolated application adapter. PostgreSQL evaluates the real receipt RLS and
// rental workflow guard; object bytes stay in a local private map.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { buildReceiptPdf } from "../../src/lib/rentals/receipt-pdf";
import { isPrivateReceiptPath } from "../../src/lib/rentals/receipt-download";
import { readTenantReceiptPdfModel } from "../../src/lib/rentals/receipt-registration";
import { userId } from "../vistoria/database";
import { seedTerm } from "../vistoria/term-fixture";
import { rentalDatabase } from "./database";
import {
  receiptCompanyTaxId,
  receiptDemoContractId,
  receiptDemoSnapshot,
} from "./receipt-download-fixture";

export async function receiptDownloadFixture(t?: import("node:test").TestContext) {
  const db = await rentalDatabase(t);
  await seedTerm(db, "cordial");
  await db.exec("reset role");
  await db.query("update rental_contracts set brand='ambas' where id=$1", [receiptDemoContractId]);
  const objects = new Map<string, Uint8Array>();
  const records = [];
  for (const [brand, competence, destination, legacy] of [
    ["cordial", "2026-12", "repassar", false],
    ["morar", "2027-01", "reter_boleto", false],
    ["cordial", "2026-11", "repassar", true],
  ] as const) {
    const { model, valores } = receiptDemoSnapshot(brand, competence, destination);
    if (legacy) delete valores.identificacaoViaLocatario;
    const path = `${receiptDemoContractId}/recibos/${competence}-123-abc.pdf`;
    const original = await buildReceiptPdf(
      model,
      await readFile(`public${model.company.logo}`),
      receiptCompanyTaxId,
    );
    await db.query("insert into storage.objects(bucket_id,name) values('rental-documents',$1)", [
      path,
    ]);
    objects.set(path, original);
    const [{ result }] = (
      await db.query<{ result: { id: string } }>(
        "select rental_register_checked_receipt($1,$2,$3,$4,'Recibo.pdf',$5) result",
        [userId, receiptDemoContractId, competence, path, valores],
      )
    ).rows;
    records.push({
      id: result.id,
      contract_id: receiptDemoContractId,
      competencia: competence,
      created_at: "2026-12-10T15:00:00Z",
      tenantDownloadAvailable: !!readTenantReceiptPdfModel(valores, competence),
      internalDownloadAvailable: isPrivateReceiptPath(path, receiptDemoContractId),
      original,
      path,
      brand,
    });
  }
  // The current record must not replace the issued snapshot.
  await db.query("update rental_tenants set nome='Nome atual que não pode aparecer'");
  await db.exec("set role authenticated");
  const scoped = new Set(["id", "contract_id", "competencia", "tipo", "status"]);
  let bucketReads = 0;
  const client = {
    rpc: async (name: string, args: Record<string, unknown>) => {
      const methods = {
        rental_workflow_can_operate: [
          "select rental_workflow_can_operate($1,$2) data",
          [args.p_id, args.p_draft],
        ],
        has_role: ["select has_role($1,$2::text) data", [args._user_id, args._role]],
        current_user_has_notification_agency_access: [
          "select has_notification_agency_access(auth.uid(),$1) data",
          [args._agency],
        ],
      } as const;
      assert.ok(Object.hasOwn(methods, name), name);
      const [sql, params] = methods[name as keyof typeof methods];
      const {
        rows: [{ data }],
      } = await db.query(sql, [...params]);
      return { data, error: null };
    },
    from(name: string) {
      assert.equal(name, "rental_emissions");
      const criteria: [string, unknown][] = [];
      const query = {
        select(columns: string) {
          assert.equal(columns, "file_path,valores");
          return query;
        },
        eq(column: string, value: unknown) {
          assert.ok(scoped.has(column));
          criteria.push([column, value]);
          return query;
        },
        async maybeSingle() {
          assert.deepEqual(new Set(criteria.map(([col]) => col)), scoped);
          const { rows } = await db.query(
            "select file_path,valores from rental_emissions where " +
              criteria.map(([col], i) => `${col}=$${i + 1}`).join(" and "),
            criteria.map(([, v]) => v),
          );
          return { data: rows[0] ?? null, error: null };
        },
      };
      return query;
    },
    storage: {
      from(bucket: string) {
        assert.equal(bucket, "rental-documents");
        return {
          async download(path: string) {
            bucketReads++;
            const visible = await db.query(
              "select name from storage.objects where bucket_id=$1 and name=$2",
              [bucket, path],
            );
            const bytes = objects.get(path);
            return {
              data:
                visible.rows.length && bytes
                  ? new Blob([new Uint8Array(bytes)], { type: "application/pdf" })
                  : null,
              error: null,
            };
          },
        };
      },
    },
  } as unknown as SupabaseClient<Database>;
  return { db, client, records, storageReads: () => bucketReads };
}
