import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { encodeJpeg } from "../imoveis/watermark-purejs.server";
import { rentalDatabase } from "../../../tests/rentals/database";
import { seedTerm, inspectionId } from "../../../tests/vistoria/term-fixture";
import { pdfStorageFixture } from "../../../tests/vistoria/pdf-storage-fixture";
import { buildPreparedInspection, ORIGINAL_MISSING } from "./term-preparation.server";
import { institutionalTerm } from "./term";
import type { InspectionData } from "./types";

// Mesma distribuição da vistoria de saída que não pôde ser emitida (188 fotos).
const rooms: Array<[string, number]> = [
  ["Hall", 10],
  ["Sala", 35],
  ["Cozinha", 30],
  ["Lavanderia", 32],
  ["Corredor", 4],
  ["Quarto 01", 27],
  ["Quarto 02", 18],
  ["Banheiro", 30],
  ["Medidor de água", 2],
];

function samplePhoto() {
  const width = 480,
    height = 640,
    data = new Uint8Array(width * height * 4);
  let seed = 20261218;
  for (let i = 0; i < data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const tone = 110 + (seed >>> 27);
    data.set([tone, tone + 8, tone + 12, 255], i);
  }
  return encodeJpeg({ width, height, data }, 80);
}

function pictures(doc: PDFDocument) {
  return doc.context
    .enumerateIndirectObjects()
    .filter(
      ([, obj]) =>
        obj instanceof PDFRawStream &&
        obj.dict.get(PDFName.of("Subtype")) === PDFName.of("Image") &&
        obj.dict.get(PDFName.of("Filter")) === PDFName.of("DCTDecode"),
    ).length;
}

async function exitInspection(t: Parameters<typeof rentalDatabase>[0]) {
  const db = await rentalDatabase(t),
    fixture = await seedTerm(db, "cordial");
  const original = samplePhoto();
  await db.exec("RESET ROLE");
  await db.query("DELETE FROM inspection_media WHERE inspection_id=$1", [inspectionId]);
  fixture.photos.clear();
  let position = 20;
  for (const [name, count] of rooms) {
    const room = (
      await db.query<{ id: string }>(
        "INSERT INTO inspection_rooms(inspection_id,name,kind,position) VALUES ($1,$2,'outro',$3) RETURNING id",
        [inspectionId, name, position++],
      )
    ).rows[0]!;
    await db.query(
      "INSERT INTO inspection_notes(inspection_id,room_id,client_key,source,status,approved_text) VALUES($1,$2,$3,'texto','revisado',$4)",
      [inspectionId, room.id, "descricao-saida-" + position, "Paredes e pintura conferidas."],
    );
    for (let k = 0; k < count; k++) {
      const key = "foto-saida-" + position + "-" + k,
        path = inspectionId + "/" + room.id + "/" + key + ".jpg";
      fixture.photos.set(path, original);
      await db.query(
        "INSERT INTO inspection_media(inspection_id,room_id,client_key,storage_path,mime,size_bytes,status,position) VALUES($1,$2,$3,$4,'image/jpeg',$5,'confirmada',$6)",
        [inspectionId, room.id, key, path, original.length, k],
      );
    }
  }
  await db.exec("SET ROLE authenticated");
  const entry = await fixture.snapshot();
  // O laudo padrão é escolhido pelo tipo da vistoria; a saída não tem termo institucional.
  const exit = { ...entry, inspection: { ...entry.inspection, kind: "saida" } } as InspectionData;
  assert.equal(institutionalTerm(exit), undefined);
  assert.ok(institutionalTerm(entry));
  assert.equal(exit.media.length, 188);
  const storage = await pdfStorageFixture(db, fixture.photos);
  return { db, fixture, entry, exit, ...storage };
}

async function build(
  snapshot: InspectionData,
  client: Awaited<ReturnType<typeof pdfStorageFixture>>["client"],
  admin = client,
  draft = false,
) {
  let compact = false;
  let result = await buildPreparedInspection(snapshot, client, compact, draft, admin);
  for (let n = 0; result.progress && n < 200; n++) {
    compact = result.progress.compact;
    result = await buildPreparedInspection(snapshot, client, compact, draft, admin);
  }
  return result;
}

test("laudo padrão de saída com 188 fotos e termo de entrada com as mesmas fotos saem completos", async (t) => {
  const { exit, entry, client, queries, readCount } = await exitInspection(t);
  const report = await build(exit, client);
  assert.equal(report.photoErrors, undefined);
  assert.ok(report.document);
  assert.equal(report.total, 188);
  assert.equal(pictures(await PDFDocument.load(report.document.bytes)), 188);
  assert.ok(queries.every((size) => size <= 6));
  assert.equal(queries.length, Math.ceil(188 / 6));

  const reads = readCount();
  const preview = await build(exit, client, client, true);
  assert.ok(preview.document);
  assert.equal(pictures(await PDFDocument.load(preview.document.bytes)), 188);

  const term = await build(entry, client);
  assert.ok(term.document);
  assert.equal(pictures(await PDFDocument.load(term.document.bytes)), 188);
  assert.equal(readCount(), reads, "nenhum original é lido de novo");
});

test("no laudo padrão: consulta instável é repetida, cópia apagada é refeita e original ausente bloqueia", async (t) => {
  const { db, exit, client, failures, fixture } = await exitInspection(t);
  assert.ok((await build(exit, client)).document);

  failures.push({ message: "TypeError: fetch failed" });
  const retried = await build(exit, client);
  assert.ok(retried.document);
  assert.equal(failures.length, 0);

  // A cópia some depois de conferida, como na expiração do cache durante a montagem.
  const expiring = (count: number) =>
    ({
      ...client,
      rpc: async () => {
        const manifest = await (client.rpc as unknown as () => Promise<{ data: unknown }>)();
        await db.query(
          "DELETE FROM inspection_pdf_photo_copies WHERE media_id IN (SELECT media_id FROM inspection_pdf_photo_copies ORDER BY media_id LIMIT $1)",
          [count],
        );
        return manifest;
      },
    }) as unknown as typeof client;
  const copies = async () =>
    (await db.query<{ n: number }>("SELECT count(*)::int n FROM inspection_pdf_photo_copies"))
      .rows[0]!.n;
  const one = await buildPreparedInspection(exit, client, false, false, expiring(2));
  assert.ok(one.document);
  assert.equal(pictures(await PDFDocument.load(one.document.bytes)), 188);
  assert.equal(await copies(), 188);

  const many = await buildPreparedInspection(exit, client, false, false, expiring(5));
  assert.equal(many.document, undefined);
  assert.equal(many.photoErrors, undefined);
  assert.ok(many.progress, "volta à preparação em lotes, sem erro");
  const resumed = await build(exit, client);
  assert.ok(resumed.document);
  assert.equal(pictures(await PDFDocument.load(resumed.document.bytes)), 188);

  const lost = exit.media[40]!;
  fixture.photos.delete(lost.storage_path);
  await db.query("DELETE FROM inspection_pdf_photo_copies WHERE media_id=$1", [lost.id]);
  const blocked = await build(exit, client);
  assert.equal(blocked.document, undefined);
  assert.deepEqual(
    blocked.photoErrors?.map((e) => e.reason),
    [ORIGINAL_MISSING],
  );
});
