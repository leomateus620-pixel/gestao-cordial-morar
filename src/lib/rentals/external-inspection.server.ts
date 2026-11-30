import { createHash } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { EXTERNAL_INSPECTION_MAX_BYTES } from "./external-inspection";

export async function readExternalInspectionPdf(file: Blob) {
  if (!file.size || file.size > EXTERNAL_INSPECTION_MAX_BYTES)
    throw new Error("Selecione um PDF de até 5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const header = new TextDecoder().decode(bytes.subarray(0, 8));
  const tail = new TextDecoder().decode(bytes.subarray(-1024));
  try {
    if (!/^%PDF-\d\.\d$/.test(header) || !/%%EOF\s*$/.test(tail)) throw new Error();
    const doc = await PDFDocument.load(bytes, {
      throwOnInvalidObject: true,
      updateMetadata: false,
    });
    if (!doc.getPageCount()) throw new Error();
  } catch {
    throw new Error("O arquivo precisa ser um PDF válido, legível e sem senha.");
  }
  return { bytes, sha: createHash("sha256").update(bytes).digest("hex") };
}
