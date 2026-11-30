// With tests/vistoria/vite.config.ts running, use Playwright from NODE_PATH.
// The browser exercises the actual cards, confirmation and receipt editor.
// Transport connects only to isolated PostgreSQL and a private in-memory byte store.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PDFDocument } from "pdf-lib";
import { readExternalInspectionPdf } from "../../src/lib/rentals/external-inspection.server";
import { buildReceiptModel } from "../../src/lib/rentals/receipt-model";
import { checkReceiptValores } from "../../src/lib/rentals/receipt-registration";
import { buildReceiptPdf } from "../../src/lib/rentals/receipt-pdf";
import { rentalDatabase } from "./database";
import { contractId, inspectionId, seedTerm } from "../vistoria/term-fixture";
import { userId } from "../vistoria/database";

const { chromium } = createRequire(import.meta.url)("playwright") as typeof import("playwright");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const out = resolve(process.env.RENTAL_QA_OUTPUT ?? "/tmp/rental-terms-receipts");
await mkdir(out, { recursive: true });
const root = "http://127.0.0.1:5176/tests/vistoria/preview.html?state=rental";
const competence = "2026-11";
const makeExternal = async (kind: string) => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  page.drawText(`Termo de vistoria de ${kind}`, { x: 76, y: 720, size: 22 });
  page.drawText("Locacao ficticia | Amostra de homologacao", { x: 76, y: 684, size: 13 });
  page.drawText("Data da vistoria: 15/01/2024", { x: 76, y: 652, size: 12 });
  return Buffer.from(await doc.save());
};

try {
  for (const brand of ["cordial", "morar"] as const) {
    const db = await rentalDatabase();
    const viewport =
      brand === "cordial" ? { width: 1280, height: 920 } : { width: 390, height: 844 };
    const ctx = await browser.newContext({ viewport, acceptDownloads: true });
    const objects = new Map<string, Buffer>();
    const original = await makeExternal("entrada");
    const exitFile = await makeExternal("saida");
    let receiptPath: string | null = null;
    let failAfterUpload = true;
    try {
      const fixture = await seedTerm(db, brand, { start: "2024-01-01", end: "2027-01-01" });
      await db.exec("RESET ROLE");
      const before = await fixture.snapshot();
      const revision = (
        await db.query<{ revision: string }>("select rental_contract_data_revision($1) revision", [
          contractId,
        ])
      ).rows[0].revision;
      const page = await ctx.newPage();
      page.setDefaultTimeout(16000);
      await ctx.route("**/__inspection_qa/**", async (route) => {
        try {
          const action = new URL(route.request().url()).pathname.split("/").pop();
          if (action === "attachments") return await route.fulfill({ json: [] });
          if (action === "receipt-state")
            return await route.fulfill({ json: Boolean(receiptPath) });
          if (action === "receipt-document" || action === "external-document") {
            const path =
              action === "receipt-document"
                ? receiptPath
                : new URL(route.request().url()).searchParams.get("path");
            const bytes = path ? objects.get(path) : null;
            if (!bytes) throw new Error("Objeto ausente");
            return await route.fulfill({
              body: bytes,
              headers: {
                "content-type": "application/pdf",
                "content-disposition": new URL(route.request().url()).searchParams.get("inline")
                  ? "inline"
                  : "attachment; filename=ficticio.pdf",
              },
            });
          }
          if (action === "external-state") {
            const rows = (
              await db.query<{
                id: string;
                status: string;
                revision: number;
                rental_kind: string;
                version: number | null;
                external_file_name: string;
                external_inspected_on: string;
                registered_at: string;
                path: string;
              }>(
                `SELECT i.id, i.status, i.revision, i.rental_kind, d.version,d.external_file_name,
              d.external_inspected_on::text, d.created_at::text registered_at, d.storage_path path
              FROM inspections i LEFT JOIN inspection_documents d
                ON d.inspection_id=i.id AND i.current_version=d.version WHERE i.rental_contract_id=$1`,
                [contractId],
              )
            ).rows;
            const entrada = rows.find((r) => r.rental_kind === "entrada");
            const saida = rows.find((r) => r.rental_kind === "saida");
            const term = (r: typeof entrada) =>
              r?.version
                ? {
                    inspectionId: r.id,
                    version: r.version,
                    fileName: r.external_file_name,
                    inspectedOn: r.external_inspected_on,
                    registeredAt: r.registered_at,
                    available: objects.has(r.path),
                  }
                : null;
            const target = (r: typeof entrada) =>
              r
                ? {
                    id: r.id,
                    revision: r.revision,
                    agency: brand,
                    finalized: !!r.version,
                    fieldRecord: r.id === inspectionId,
                  }
                : null;
            return await route.fulfill({
              json: {
                contractId,
                brand,
                unlocked: true,
                contractRevision: revision,
                existingInspectionId: entrada?.id,
                existingInspectionStatus: entrada?.status,
                entryHasDocument: !!entrada?.version,
                entryExternalTerm: term(entrada),
                entryImport: target(entrada),
                entryRooms: [],
                exitUnlocked: !!entrada?.version,
                exitMissing: entrada?.version ? null : "entry_not_finished",
                exitInspectionId: saida?.id,
                exitInspectionStatus: saida?.status,
                exitHasDocument: !!saida?.version,
                exitExternalTerm: term(saida),
                exitImport: target(saida),
              },
            });
          }
          if (action === "external-confirm") {
            const request = route.request();
            const form = await new Response(new Uint8Array(request.postDataBuffer()!), {
              headers: { "content-type": request.headers()["content-type"] },
            }).formData();
            const d = JSON.parse(String(form.get("confirmation")));
            const file = form.get("file") as File;
            const { bytes, sha } = await readExternalInspectionPdf(file);
            const path = `${contractId}/vistorias-externas/${d.kind}-${sha}.pdf`;
            if (!objects.has(path)) {
              objects.set(path, Buffer.from(bytes));
              await db.query(
                "insert into storage.objects(bucket_id,name) values('rental-documents',$1)",
                [path],
              );
            }
            if (failAfterUpload) {
              failAfterUpload = false;
              throw new Error("Interrupção simulada antes do registro. Tente novamente.");
            }
            const result = await db.query(
              `select rental_confirm_external_inspection($1,$2,$3,$4,$5,$6,$7,NULL,$8,$9,$10,$11,$12) result`,
              [
                userId,
                contractId,
                d.kind,
                brand,
                d.inspectionId,
                d.revision,
                d.contractRevision,
                path,
                file.name,
                bytes.byteLength,
                sha,
                d.inspectedOn,
              ],
            );
            return await route.fulfill({ json: result.rows[0] });
          }
          const body = JSON.parse(route.request().postData() ?? "{}");
          if (action === "sign-document") {
            await db.exec("SET ROLE authenticated");
            const matches = await db.query<{ storage_path: string }>(
              "select storage_path from inspection_documents where inspection_id=$1 and version=$2",
              [body.inspectionId, body.version],
            );
            await db.exec("RESET ROLE");
            assert.equal(matches.rows.length, 1);
            return await route.fulfill({
              json: {
                url:
                  "/__inspection_qa/external-document?" +
                  new URLSearchParams({
                    path: matches.rows[0].storage_path,
                    ...(body.download ? {} : { inline: "1" }),
                  }),
              },
            });
          }
          if (action === "receipt") {
            const model = buildReceiptModel(body.contract, body.input);
            assert.equal(model.totalPagar, 897.59);
            assert.equal(
              model.totalReceber,
              body.input.condominioDestino === "reter_boleto" ? 568.77 : 831.85,
            );
            const values = checkReceiptValores(
              contractId,
              competence,
              {
                ...body.input,
                totalPagar: model.totalPagar,
                totalReceber: model.totalReceber,
              },
              true,
            );
            const path = `${contractId}/recibos/${competence}-${Date.now()}-abc.pdf`;
            const pdf = await buildReceiptPdf(
              model,
              await readFile(resolve("public", model.company.logo.slice(1))),
            );
            objects.set(path, Buffer.from(pdf));
            await db.query(
              "insert into storage.objects(bucket_id,name) values('rental-documents',$1)",
              [path],
            );
            await db.query("select rental_register_checked_receipt($1,$2,$3,$4,$5,$6)", [
              userId,
              contractId,
              competence,
              path,
              model.fileName,
              values,
            ]);
            receiptPath = path;
            await writeFile(
              resolve(out, `recibo-${brand}-${body.input.condominioDestino}.pdf`),
              pdf,
            );
            return await route.fulfill({ json: true });
          }
          throw new Error("Transporte de teste desconhecido");
        } catch (error) {
          return route.fulfill({ status: 409, body: String(error) });
        }
      });
      const shot = (name: string) =>
        page.screenshot({ path: resolve(out, `${name}-${brand}.jpg`), quality: 80 });
      const externalUrl = root + "&externalQa";
      await page.goto(externalUrl + "&dirty");
      await page
        .getByText(/Use Salvar alterações/)
        .first()
        .waitFor();
      assert.equal(
        await page.getByRole("button", { name: "Usar PDF existente" }).isDisabled(),
        true,
      );
      await page.goto(externalUrl);
      const entry = page.locator("#entrada");
      const exit = page.locator("#saida");
      assert.equal(
        await exit.getByRole("button", { name: "Anexar termo existente (PDF)" }).isDisabled(),
        true,
      );
      await entry.getByRole("button", { name: "Usar PDF existente" }).click();
      const dialog = page.getByRole("dialog");
      const file = dialog.getByLabel("Selecionar PDF");
      await file.setInputFiles({
        name: "Entrada fictícia.pdf",
        mimeType: "application/pdf",
        buffer: original,
      });
      await dialog.getByLabel(/Data da vistoria/).fill("2024-01-15");
      await dialog.getByRole("checkbox").check();
      await dialog.evaluate((element) => {
        element.scrollTop = 0;
      });
      await shot("conferencia-termo");
      const submit = dialog.getByRole("button", { name: "Confirmar e usar PDF existente" });
      await submit.click();
      await dialog.getByText(/Interrupção simulada/).waitFor();
      assert.equal((await db.query("select id from inspection_documents")).rows.length, 0);
      await submit.click();
      await entry.getByText("Termo anexado").waitFor();
      assert.equal(objects.size, 1);
      assert.equal((await fixture.snapshot()).rooms.length, before.rooms.length);
      assert.equal((await fixture.snapshot()).media.length, before.media.length);
      await page.reload();
      await entry.getByText("Termo anexado").waitFor();
      await shot("termo-registrado");
      const popup = page.waitForEvent("popup");
      await entry.getByRole("button", { name: "Ver PDF", exact: true }).click();
      const previewTab = await popup;
      await previewTab.waitForURL(/external-document\?.*inline=1/);
      await previewTab.close();
      const incoming = page.waitForEvent("download");
      await entry.getByRole("button", { name: "Baixar", exact: true }).click();
      const received = await incoming;
      await received.saveAs(resolve(out, `termo-entrada-${brand}.pdf`));
      assert.deepEqual(await readFile(resolve(out, `termo-entrada-${brand}.pdf`)), original);

      await exit.getByRole("button", { name: "Anexar termo existente (PDF)" }).click();
      await file.setInputFiles({
        name: "Saída fictícia.pdf",
        mimeType: "application/pdf",
        buffer: exitFile,
      });
      await dialog.getByRole("checkbox").check();
      await dialog.getByRole("button", { name: "Confirmar e anexar" }).click();
      await exit.getByText("Termo anexado").waitFor();
      const exitDownload = page.waitForEvent("download");
      await exit.getByRole("button", { name: "Baixar", exact: true }).click();
      await (await exitDownload).saveAs(resolve(out, `termo-saida-${brand}.pdf`));
      assert.deepEqual(await readFile(resolve(out, `termo-saida-${brand}.pdf`)), exitFile);
      assert.deepEqual(
        (await db.query("select entry_inspection_id from inspections where rental_kind='saida'"))
          .rows,
        [{ entry_inspection_id: inspectionId }],
      );

      // Open each destination as a new emission, then reopen the stored bytes after reload.
      for (const destination of ["repassar", "reter_boleto"] as const) {
        await page.goto(root + "&receiptQa");
        await page.getByRole("button", { name: "Emitir recibo" }).click();
        await page.getByLabel("Empresa do recibo").selectOption(brand);
        await page.getByRole("textbox", { name: "Condomínio", exact: true }).fill("263,08");
        if (destination === "reter_boleto") {
          await page.getByRole("radio", { name: "Reter para pagar o boleto" }).check();
          await page.getByText("R$ 897,59", { exact: true }).waitFor();
          await page.getByText("R$ 568,77", { exact: true }).waitFor();
          await page
            .getByRole("textbox", { name: "Condomínio", exact: true })
            .evaluate((el) => el.scrollIntoView({ block: "center" }));
          await shot("recibo-condominio");
          await page
            .getByText("Descontos do proprietário", { exact: true })
            .evaluate((el) => el.scrollIntoView({ block: "start" }));
          await shot("recibo-descontos-totais");
          await page.getByRole("button", { name: "Gerar PDF e guardar" }).scrollIntoViewIfNeeded();
          await shot("recibo-previa-final");
        } else await page.getByText("R$ 831,85", { exact: true }).waitFor();
        assert.equal(
          await page.locator('[role="dialog"]').evaluate((el) => el.scrollWidth <= el.clientWidth),
          true,
        );
        await page.getByRole("button", { name: "Gerar PDF e guardar" }).click();
        await page.getByRole("button", { name: "Baixar recibo guardado" }).waitFor();
        await page.reload();
        const download = page.waitForEvent("download");
        await page.getByRole("button", { name: "Baixar recibo guardado" }).click();
        const loaded = await download;
        const bytes = await readFile((await loaded.path())!);
        assert.deepEqual(bytes, objects.get(receiptPath!));
        assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
      }
      console.log(
        brand,
        "· revisão, retry, PDF preservado, precedência da saída e recibos com os dois destinos",
      );
    } finally {
      await ctx.close();
      await db.close();
    }
  }
} finally {
  await browser.close();
}
