import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { decodePDFRawStream, PDFArray, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { buildReceiptPdf, buildTenantReceiptPdf } from "./receipt-pdf";
import { readTenantReceiptPdfModel, receiptValoresSchema } from "./receipt-registration";
import {
  printedTenant,
  privateExpense,
  receiptCompanyTaxId,
  receiptDemoSnapshot,
} from "../../../tests/rentals/receipt-download-fixture";

function extractDrawnText(pdf: PDFDocument) {
  const contents = pdf.getPage(0).node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray() : [contents];
  const latin = new TextDecoder("windows-1252");
  // This renderer writes WinAnsi hex strings to the Tj operator.
  return streams.flatMap((ref) => {
    const stream = pdf.context.lookup(ref);
    if (!(stream instanceof PDFRawStream)) throw new Error("Fluxo PDF inesperado.");
    const operators = latin.decode(decodePDFRawStream(stream).decode());
    return [...operators.matchAll(/<([\da-f]+)>\s+Tj/gi)].map(([, hex]) =>
      latin.decode(Buffer.from(hex, "hex")),
    );
  });
}

describe("via do locatário de recibos arquivados", () => {
  it.each([
    ["cordial", "repassar"],
    ["cordial", "reter_boleto"],
    ["morar", "repassar"],
    ["morar", "reter_boleto"],
  ] as const)(
    "reproduz apenas o texto da via %s/%s, a partir do snapshot",
    async (brand, destination) => {
      const { valores, model } = receiptDemoSnapshot(brand, "2026-12", destination);
      const logo = await readFile(`public${model.company.logo}`);
      const original = await PDFDocument.load(
        await buildReceiptPdf(model, logo, receiptCompanyTaxId),
      );
      const projected = readTenantReceiptPdfModel(valores, "2026-12");
      expect(projected).toBeTruthy();
      const tenant = await PDFDocument.load(await buildTenantReceiptPdf(projected!, logo));
      const originalText = extractDrawnText(original);
      const tenantText = extractDrawnText(tenant);
      expect(tenantText).toEqual(originalText.slice(0, tenantText.length));
      expect(tenantText.join(" ")).toMatch(/Total a pagar:\s*R\$\s*897,59/);
      expect(tenantText).toContain(printedTenant.replace(/^/, "Locatário(a): "));
      expect(tenantText).toContain("Vencimento: 10/12/2026");
      expect(tenantText).toContain("Condomínio");
      expect(tenantText.join(" ")).not.toMatch(
        /Honorários|Total a receber|Valor locador|Valor retido|Condomínio retido|1 via locador|1 via imob|comprovantes/i,
      );
      expect(tenantText.join(" ")).not.toContain(privateExpense);
      expect(originalText.join(" ")).toContain(privateExpense);
      expect(tenant.getPageCount()).toBe(1);
      for (const key of ["Names", "Metadata", "AcroForm", "OCProperties", "AF"]) {
        expect(tenant.catalog.has(PDFName.of(key))).toBe(false);
      }
      expect(JSON.stringify(projected)).not.toMatch(
        /honorarios|ajustesProprietario|condominioDestino|comprovantePath|totalReceber/i,
      );
    },
  );

  it("oferece só o original quando faltam identificação ou valores reconciliáveis", () => {
    const { valores } = receiptDemoSnapshot("morar", "2026-12", "reter_boleto");
    const { identificacaoViaLocatario: _header, ...historical } = valores;
    expect(receiptValoresSchema.safeParse(historical).success).toBe(true);
    expect(readTenantReceiptPdfModel(historical, "2026-12")).toBeNull();
    expect(readTenantReceiptPdfModel({ ...valores, totalPagar: 897.6 }, "2026-12")).toBeNull();
    expect(
      readTenantReceiptPdfModel({ ...valores, vencimento: "2026-12-32" }, "2026-12"),
    ).toBeNull();
    expect(readTenantReceiptPdfModel(valores, "2026-11")).toBeNull();
  });

  it("valida o cabeçalho congelado e afasta campos alheios à via", () => {
    const { valores } = receiptDemoSnapshot("cordial", "2026-12", "repassar");
    const header = valores.identificacaoViaLocatario!;
    expect(
      readTenantReceiptPdfModel(
        { ...valores, identificacaoViaLocatario: { ...header, ownerTaxId: "99-ficticio" } },
        "2026-12",
      ),
    ).toBeNull();
  });
});
