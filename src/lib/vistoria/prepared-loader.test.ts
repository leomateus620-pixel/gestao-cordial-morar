import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { encodeJpeg } from "../imoveis/watermark-purejs.server";
import {
  COPY_UNAVAILABLE,
  ORIGINAL_MISSING,
  preparedImageLoader,
  type PrintPlanPhoto,
} from "./term-preparation.server";

type Client = SupabaseClient<Database>;
type Row = { media_id: string; profile: string; source_version: string; jpeg_base64: string };

function plan(count: number): PrintPlanPhoto[] {
  return Array.from({ length: count }, (_, n) => ({
    id: "media-" + n,
    path: "vistoria/comodo/foto-" + n + ".jpg",
    number: n + 1,
    room: "Cômodo " + Math.floor(n / 7),
    source: "v1",
    profile: "regular-1",
    size: 10,
  }));
}
const bytesOf = (n: number) => Uint8Array.of(0xff, 0xd8, n & 255, n >> 8);

/** Banco simulado com atraso: as leituras simultâneas realmente se cruzam. */
function store(photos: PrintPlanPhoto[], without: number[] = []) {
  const rows = new Map<string, Row>();
  photos.forEach((p, n) => {
    if (!without.includes(n))
      rows.set(p.id, {
        media_id: p.id,
        profile: p.profile,
        source_version: p.source,
        jpeg_base64: Buffer.from(bytesOf(n)).toString("base64"),
      });
  });
  const groups: string[][] = [],
    singles: string[] = [],
    failures: unknown[] = [],
    saved: string[] = [];
  const admin = {
    from: () => ({
      select: () => ({
        in: (_: string, ids: string[]) => {
          let single = false;
          const run = async () => {
            if (single) singles.push(ids[0]!);
            else groups.push(ids);
            await new Promise((r) => setTimeout(r, 2));
            const failure = failures.shift();
            if (failure) return { data: null, error: failure };
            return { data: ids.flatMap((id) => rows.get(id) ?? []), error: null };
          };
          const builder = {
            eq() {
              single = true;
              return builder;
            },
            then: <A, B>(ok: (v: Awaited<ReturnType<typeof run>>) => A, ko?: (e: unknown) => B) =>
              run().then(ok, ko),
          };
          return builder;
        },
      }),
      upsert: async (row: Row) => {
        saved.push(row.media_id);
        rows.set(row.media_id, row);
        return { error: null };
      },
    }),
  } as unknown as Client;
  return { admin, rows, groups, singles, failures, saved };
}
const noStorage = {
  storage: {
    from: () => ({
      download: async () => ({ data: null, error: { status: 404, message: "Object not found" } }),
    }),
  },
} as unknown as Client;
const sleep = async () => {};

test("pedidos em pares simultâneos entregam todas as fotos com uma leitura por grupo", async () => {
  const photos = plan(188),
    db = store(photos),
    loader = preparedImageLoader(photos, noStorage, db.admin);
  for (let n = 0; n < photos.length; n += 2) {
    const pair = await Promise.all(photos.slice(n, n + 2).map((p) => loader.load(p.path)));
    pair.forEach((got, k) => assert.deepEqual(got.bytes, bytesOf(n + k)));
  }
  assert.equal(db.groups.length, Math.ceil(188 / 6));
  assert.equal(db.singles.length, 0);
  assert.ok(db.groups.every((ids) => ids.length <= 6));
  assert.ok(loader.state.peak <= 6);
});

test("cômodos com quantidade ímpar e pares que cruzam grupos não perdem fotos", async () => {
  const photos = plan(188),
    db = store(photos),
    loader = preparedImageLoader(photos, noStorage, db.admin);
  let n = 0;
  for (const size of [10, 35, 30, 32, 4, 27, 18, 30, 2])
    for (let j = 0; j < size; j += 2) {
      const count = Math.min(2, size - j);
      const row = await Promise.all(photos.slice(n, n + count).map((p) => loader.load(p.path)));
      row.forEach((got, k) => assert.deepEqual(got.bytes, bytesOf(n + k)));
      n += count;
    }
  assert.equal(n, 188);
  assert.equal(db.singles.length, 0);
});

test("pedidos fora de ordem, todos de uma vez e repetidos entregam a foto certa com memória limitada", async () => {
  const photos = plan(50),
    db = store(photos),
    loader = preparedImageLoader(photos, noStorage, db.admin);
  for (let n = photos.length - 1; n >= 0; n -= 7)
    assert.deepEqual((await loader.load(photos[n]!.path)).bytes, bytesOf(n));
  for (const n of [3, 47, 20, 3, 31, 0, 47])
    assert.deepEqual((await loader.load(photos[n]!.path)).bytes, bytesOf(n));
  const twice = await Promise.all([loader.load(photos[9]!.path), loader.load(photos[9]!.path)]);
  twice.forEach((got) => assert.deepEqual(got.bytes, bytesOf(9)));
  assert.ok(loader.state.peak <= 12, "no máximo dois grupos em memória");

  const all = store(photos),
    burst = preparedImageLoader(photos, noStorage, all.admin);
  const got = await Promise.all(photos.map((p) => burst.load(p.path)));
  got.forEach((g, n) => assert.deepEqual(g.bytes, bytesOf(n)));
  assert.ok(burst.state.peak <= 12);
  assert.equal(all.saved.length, 0);
});

test("falha transitória na consulta é repetida; falha persistente bloqueia com a mensagem correta", async () => {
  const photos = plan(12),
    db = store(photos);
  db.failures.push({ message: "TypeError: fetch failed" }, { status: 503, message: "indisponível" });
  const loader = preparedImageLoader(photos, noStorage, db.admin, { sleep });
  for (let n = 0; n < 12; n += 2) {
    const pair = await Promise.all(photos.slice(n, n + 2).map((p) => loader.load(p.path)));
    pair.forEach((got, k) => assert.deepEqual(got.bytes, bytesOf(n + k)));
  }
  assert.equal(db.failures.length, 0);

  const down = store(photos);
  for (let n = 0; n < 20; n++) down.failures.push({ message: "fetch failed" });
  const blocked = preparedImageLoader(photos, noStorage, down.admin, { sleep });
  await assert.rejects(blocked.load(photos[0]!.path), { message: COPY_UNAVAILABLE });
  assert.equal(blocked.state.incomplete, false);
});

test("cópia ausente é refeita do original; original ausente bloqueia; excesso volta à preparação", async () => {
  const photos = plan(12);
  const data = new Uint8Array(64 * 48 * 4).fill(180);
  const original = encodeJpeg({ width: 64, height: 48, data }, 85);
  const reads: string[] = [];
  const storage = {
    storage: {
      from: () => ({
        download: async (path: string) => {
          reads.push(path);
          return { data: new Blob([new Uint8Array(original)]), error: null };
        },
      }),
    },
  } as unknown as Client;

  const db = store(photos, [4]);
  const loader = preparedImageLoader(photos, storage, db.admin);
  for (const p of photos) {
    const got = await loader.load(p.path);
    assert.ok(got.bytes.length > 0);
  }
  assert.deepEqual(reads, [photos[4]!.path]);
  assert.deepEqual(db.saved, ["media-4"]);
  assert.equal(loader.state.incomplete, false);

  const gone = store(photos, [4]);
  const absent = preparedImageLoader(photos, noStorage, gone.admin);
  await assert.rejects(absent.load(photos[4]!.path), { message: ORIGINAL_MISSING });
  assert.deepEqual((await absent.load(photos[5]!.path)).bytes, bytesOf(5));

  const many = store(photos, [0, 1, 2, 3, 4]);
  const limited = preparedImageLoader(photos, storage, many.admin);
  const results = [];
  for (const p of photos) results.push(await limited.load(p.path).then(() => true, () => false));
  assert.deepEqual(results.slice(0, 5), [true, true, true, false, false]);
  assert.ok(results.slice(5).every(Boolean));
  assert.equal(limited.state.incomplete, true);
  assert.equal(many.saved.length, 3);
});
