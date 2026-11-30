// Run with tests/vistoria/vite.config.ts and Playwright in NODE_PATH.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PDFDocument } from "pdf-lib";
import {
  readInternalReceiptDownload,
  readTenantReceiptDownload,
  type ReceiptDownloadScope,
} from "../../src/lib/rentals/receipt-download.server";
import { receiptDownloadFixture } from "./receipt-download-db";
import { userId } from "../vistoria/database";

const { chromium } = createRequire(import.meta.url)("playwright") as typeof import("playwright");
const target = "http://127.0.0.1:5176/tests/vistoria/preview.html?state=rental&receiptDownloadQa";
const output = resolve(process.env.RECEIPT_DOWNLOAD_QA ?? "/tmp/receipt-download-qa");
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const device of ["desktop", "celular"] as const) {
    const { db, client, records } = await receiptDownloadFixture();
    const context = await browser.newContext({
      viewport: device === "desktop" ? { width: 1280, height: 900 } : { width: 390, height: 844 },
      acceptDownloads: true,
      hasTouch: device === "celular",
      isMobile: device === "celular",
    });
    try {
      const before = await db.query("select id,valores from rental_emissions order by competencia");
      const page = await context.newPage();
      const action = page.getByRole("button", { name: "Baixar recibo", exact: true });
      await page.route("**/__inspection_qa/**", async (route) => {
        const url = new URL(route.request().url());
        const path = url.pathname.split("/").at(-1);
        try {
          if (path === "receipt-download-record") {
            const found = records.find(
              (r) => r.competencia === url.searchParams.get("competencia"),
            );
            if (!found) return route.fulfill({ json: null });
            const { original: _bytes, path: _storage, brand: _brand, ...visible } = found;
            return route.fulfill({ json: visible });
          }
          const scope: ReceiptDownloadScope = JSON.parse(route.request().postData() ?? "{}");
          if (path === "receipt-tenant-view") {
            return route.fulfill({ json: await readTenantReceiptDownload(client, userId, scope) });
          }
          if (path === "receipt-internal-download") {
            const response = await readInternalReceiptDownload(client, userId, scope);
            return route.fulfill({
              status: response.status,
              headers: Object.fromEntries(response.headers),
              body: Buffer.from(await response.arrayBuffer()),
            });
          }
          return route.fulfill({ status: 404 });
        } catch (error) {
          return route.fulfill({
            status: 403,
            body: error instanceof Error ? error.message : "Acesso recusado.",
          });
        }
      });

      const menu = page.getByRole("menu");
      const tenant = page.getByRole("menuitem", { name: "Baixar só a via do locatário" });
      const internal = page.getByRole("menuitem", { name: /Baixar as três vias/ });
      async function open() {
        if (device === "celular") await action.tap();
        else {
          await action.focus();
          await action.press("Enter");
        }
        await menu.waitFor();
      }
      async function save(item: typeof tenant, name: string) {
        const started = page.waitForEvent("download");
        if (device === "celular") await item.tap();
        else {
          await item.focus();
          await page.keyboard.press("Enter");
        }
        const file = await started;
        assert.equal(await file.failure(), null);
        await file.saveAs(resolve(output, name));
        return file.suggestedFilename();
      }
      await page.goto(target);
      for (const record of records) {
        await page.getByLabel("Competência", { exact: true }).selectOption(record.competencia);
        await page
          .getByText(
            `Recibo emitido · ${record.competencia.slice(5)}/${record.competencia.slice(0, 4)}`,
          )
          .waitFor();
        await page.reload();
        await open();
        await internal.getByText("Uso interno", { exact: true }).waitFor();
        const box = await menu.boundingBox();
        assert.ok(box && box.x >= 0 && box.x + box.width <= (page.viewportSize()?.width ?? 0) + 1);
        const [year, month] = record.competencia.split("-");
        const label = `${month}-${year}`;
        const prefix = `${record.brand}-${label}`;
        await page.screenshot({
          path: resolve(
            output,
            `${device}-${record.tenantDownloadAvailable ? record.brand : "legado"}.jpg`,
          ),
          quality: 80,
          animations: "disabled",
        });
        if (record.tenantDownloadAvailable) {
          assert.equal(
            await save(tenant, `${prefix}-locatario.pdf`),
            `Recibo - ${label} - Via do locatário.pdf`,
          );
          assert.equal(
            (
              await PDFDocument.load(await readFile(resolve(output, `${prefix}-locatario.pdf`)))
            ).getPageCount(),
            1,
          );
          await open();
        } else {
          assert.equal(await tenant.isEnabled(), false);
          await menu.getByText(/não tem os dados arquivados necessários/).waitFor();
        }
        assert.equal(
          await save(internal, `${prefix}-interno.pdf`),
          `Recibo - ${label} - Três vias.pdf`,
        );
        assert.deepEqual(
          await readFile(resolve(output, `${prefix}-interno.pdf`)),
          Buffer.from(record.original),
        );
      }
      const morar = records[1];
      await page.getByLabel("Competência", { exact: true }).selectOption(morar.competencia);
      await action.waitFor();
      await db.exec("select set_config('test.morar','off',false)");
      await open();
      await tenant.click();
      await page
        .getByRole("alert")
        .getByText(/indisponível para esta imobiliária/)
        .waitFor();
      const after = await db.query("select id,valores from rental_emissions order by competencia");
      assert.deepEqual(after.rows, before.rows);
      console.log(
        device,
        "· Cordial, Morar, legado, recarga, competência, escopo e original byte a byte",
      );
    } finally {
      await context.close();
      await db.close();
    }
  }
} finally {
  await browser.close();
}
