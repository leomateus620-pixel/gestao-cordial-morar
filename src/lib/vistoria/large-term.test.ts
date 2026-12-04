import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { encodeJpeg } from "../imoveis/watermark-purejs.server";
import { rentalDatabase } from "../../../tests/rentals/database";
import { seedTerm, inspectionId } from "../../../tests/vistoria/term-fixture";
import { pdfStorageFixture } from "../../../tests/vistoria/pdf-storage-fixture";
import { buildPreparedInspection, PDF_LIMIT } from "./term-preparation.server";
import { printPhoto } from "./print-photo.server";
import { readImageHeader } from "./image-prepare";

function samplePhoto() {
  const width = 1440,
    height = 1920,
    data = new Uint8Array(width * height * 4);
  let seed = 20261204;
  for (let i = 0; i < data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const tone = 120 + (seed >>> 27);
    data.set([tone, tone + 10, tone + 14, 255], i);
  }
  return encodeJpeg({ width, height, data }, 85);
}

test("125 fotos em 11 cômodos: retomada, PDF completo, hash e registro de uma versão", async (t) => {
  const db = await rentalDatabase(t),
    fixture = await seedTerm(db, "cordial");
  const original = samplePhoto();
  for (const [profile, side] of [
    ["regular-1", 1280],
    ["detail-1", 1600],
    ["compact-1", 1024],
  ] as const) {
    const header = readImageHeader(printPhoto(original, profile))!;
    assert.equal(header.height, side);
    assert.equal(header.width / header.height, 0.75);
  }
  assert.throws(() => printPhoto(Uint8Array.of(1, 2, 3), "regular-1"));
  const before = await fixture.snapshot();
  for (let n = 0; n < 4; n++) {
    const room = (
      await db.query<{ id: string }>(
        "INSERT INTO inspection_rooms(inspection_id,name,kind,position) VALUES ($1,$2,'outro',$3) RETURNING id",
        [inspectionId, "Ambiente complementar " + n, 7 + n],
      )
    ).rows[0];
    await db.query(
      "INSERT INTO inspection_notes(inspection_id,room_id,client_key,source,status,approved_text) VALUES($1,$2,$3,'texto','revisado',$4)",
      [inspectionId, room.id, "descricao-ambiente-" + n, "Paredes e pintura conferidas."],
    );
    for (let k = n; k < 106; k += 4) {
      const key = "foto-complementar-" + k,
        path = inspectionId + "/" + room.id + "/" + key + ".jpg";
      fixture.photos.set(path, original);
      await db.query(
        "INSERT INTO inspection_media(inspection_id,room_id,client_key,storage_path,mime,size_bytes,status,position,caption) VALUES($1,$2,$3,$4,'image/jpeg',$5,'confirmada',$6,$7)",
        [inspectionId, room.id, key, path, original.length, k, "Foto da parede " + k],
      );
    }
  }
  await db.query("UPDATE inspections SET plan_confirmed=true WHERE id=$1", [inspectionId]);
  const canonical = await fixture.snapshot();
  assert.equal(canonical.rooms.length, 11);
  assert.equal(canonical.media.length, 125);
  const originalBytes = Array.from(fixture.photos.values()).reduce((n, v) => n + v.length, 0);
  assert.ok(originalBytes > 30 * 1048576);
  const { client, readCount } = await pdfStorageFixture(db, fixture.photos);
  const permissions = (
    await db.query<{ client: boolean; worker: boolean }>(
      "SELECT has_function_privilege('authenticated','inspection_pdf_photo_manifest(uuid)','execute') AS client, has_function_privilege('service_role','inspection_pdf_photo_manifest(uuid)','execute') AS worker",
    )
  ).rows[0];
  assert.deepEqual(permissions, { client: false, worker: true });
  let compact = false;
  let result = await buildPreparedInspection(canonical, client, compact, false, client);
  assert.equal(result.progress?.prepared, 3);
  for (let n = 0; result.progress && n < 100; n++) {
    compact = result.progress.compact;
    result = await buildPreparedInspection(canonical, client, compact, false, client);
  }
  assert.ok(result.document);
  assert.equal(result.total, 125);
  assert.ok(result.document.bytes.length < originalBytes * 0.8);
  assert.ok(result.document.bytes.length < PDF_LIMIT);
  const actual = await PDFDocument.load(result.document.bytes);
  const pictures = actual.context
    .enumerateIndirectObjects()
    .filter(
      ([, obj]) =>
        obj instanceof PDFRawStream &&
        obj.dict.get(PDFName.of("Subtype")) === PDFName.of("Image") &&
        obj.dict.get(PDFName.of("Filter")) === PDFName.of("DCTDecode"),
    );
  assert.equal(pictures.length, 125);
  const reads = readCount();
  const again = await buildPreparedInspection(canonical, client, compact, false, client);
  assert.equal(again.document?.sha, result.document.sha);
  assert.equal(readCount(), reads);
  assert.equal(
    (await db.query("SELECT id FROM inspection_documents WHERE inspection_id=$1", [inspectionId]))
      .rows.length,
    0,
  );
  await fixture.emit(canonical, result.document);
  const downloaded = await fixture.download(1);
  assert.equal(createHash("sha256").update(downloaded.bytes).digest("hex"), result.document.sha);
  assert.equal((await fixture.snapshot()).inspection.current_version, 1);
  assert.equal(before.inspection.current_version, 0);
  t.diagnostic(
    `125 fotos: originais ${originalBytes} B, termo ${downloaded.bytes.length} B, ${actual.getPageCount()} páginas`,
  );
});

test("aplica o limite real, prioriza fotos comuns na compactação e impede registro acima do teto", async (t) => {
  const db = await rentalDatabase(t);
  const fixture = await seedTerm(db, "morar");
  const canonical = await fixture.snapshot();
  const { client } = await pdfStorageFixture(db, fixture.photos);
  const huge = 7 * 1048576;
  const manifest = Object.fromEntries(
    canonical.media.map((p) => [
      p.id,
      { source: "v1", sizes: { "regular-1": huge, "compact-1": huge, "detail-1": huge } },
    ]),
  );
  const admin = { ...client, rpc: async () => ({ data: manifest }) } as unknown as typeof client;
  const next = await buildPreparedInspection(canonical, client, false, false, admin);
  assert.equal(next.progress?.compact, true);
  await assert.rejects(
    buildPreparedInspection(canonical, client, true, false, admin),
    /limite é 100 MiB/,
  );
  const livingRoom = canonical.rooms.find((room) => room.name === "Sala de estar");
  assert.ok(livingRoom);
  const smallPhoto = canonical.media.find((photo) => photo.room_id === livingRoom.id && !photo.meter);
  assert.ok(smallPhoto);
  manifest[smallPhoto.id].sizes["regular-1"] = 10_000;
  const { planPrintPhotos } = await import("./term-preparation.server");
  const plan = planPrintPhotos(canonical, manifest, true, PDF_LIMIT, false);
  assert.equal(plan.find((p) => p.id === smallPhoto.id)?.profile, "regular-1");
  const meterIds = canonical.media.filter((p) => p.meter).map((p) => p.id);
  assert.ok(
    meterIds.length > 0 &&
      plan.filter((p) => meterIds.includes(p.id)).every((p) => p.profile === "detail-1"),
  );
  assert.ok(plan.some((p) => p.profile === "compact-1"));
  assert.equal(
    (await db.query("SELECT id FROM inspection_documents WHERE inspection_id=$1", [inspectionId]))
      .rows.length,
    0,
  );
});
