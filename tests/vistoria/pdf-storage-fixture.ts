import { readFile } from "node:fs/promises";
import type { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../src/integrations/supabase/types";
import { inspectionId } from "./term-fixture";

type Copy = Database["public"]["Tables"]["inspection_pdf_photo_copies"]["Insert"];

// Local HTTP/storage stand-in. The cache, source versions, grants and manifest use the real migration.
export async function pdfStorageFixture(db: PGlite, photos: Map<string, Uint8Array>) {
  await db.exec(`
    RESET ROLE;
    CREATE TABLE storage.buckets(id text PRIMARY KEY, public boolean, file_size_limit integer);
    INSERT INTO storage.buckets VALUES('inspection-media',false,31457280);
    ALTER TABLE storage.objects ADD COLUMN version text DEFAULT '1',
      ADD COLUMN metadata jsonb DEFAULT '{}', ADD COLUMN updated_at timestamptz DEFAULT now();
  `);
  await db.exec(
    await readFile(
      new URL("../../drizzle/migrations/0138_inspection_pdf_photos.sql", import.meta.url),
      "utf8",
    ),
  );
  for (const path of photos.keys())
    await db.query("INSERT INTO storage.objects(bucket_id,name) VALUES('inspection-media',$1)", [
      path,
    ]);
  const sizes = await db.query<{ file_size_limit: number }>(
    "SELECT file_size_limit FROM storage.buckets WHERE id='inspection-media'",
  );
  let reads = 0,
    active = 0,
    peak = 0;
  const queries: number[] = [];
  const failures: unknown[] = [];
  const client = {
    storage: {
      getBucket: async () => ({ data: sizes.rows[0] }),
      from: () => ({
        download: async (path: string) => {
          reads++;
          const bytes = photos.get(path);
          if (!bytes) return { data: null, error: { status: 404, message: "Object not found" } };
          return { data: new Blob([new Uint8Array(bytes)]), error: null };
        },
      }),
    },
    rpc: async () => ({
      data: (
        await db.query<{ m: unknown }>("SELECT inspection_pdf_photo_manifest($1) m", [inspectionId])
      ).rows[0].m,
    }),
    from: () => ({
      upsert: async (c: Copy) => {
        await db.query(
          `INSERT INTO inspection_pdf_photo_copies(media_id,profile,source_version,jpeg_base64,byte_size) VALUES($1,$2,$3,$4,$5)
          ON CONFLICT(media_id,profile) DO UPDATE SET jpeg_base64=EXCLUDED.jpeg_base64,source_version=EXCLUDED.source_version,byte_size=EXCLUDED.byte_size`,
          [c.media_id, c.profile, c.source_version, c.jpeg_base64, c.byte_size],
        );
        return { error: null };
      },
      select: () => ({
        // Leitura de grupo (await direto) ou de uma foto (.eq encadeado), como no cliente real.
        in: (_: string, ids: string[]) => {
          const filters: Array<[string, string]> = [];
          const run = async () => {
            queries.push(ids.length);
            active++;
            peak = Math.max(peak, active);
            try {
              await new Promise((r) => setTimeout(r, 1));
              const failure = failures.shift();
              if (failure) return { data: null, error: failure };
              const rows = (
                await db.query<Record<string, string>>(
                  "SELECT * FROM inspection_pdf_photo_copies WHERE media_id=ANY($1::uuid[])",
                  [ids],
                )
              ).rows;
              return {
                data: rows.filter((row) => filters.every(([k, v]) => row[k] === v)),
                error: null,
              };
            } finally {
              active--;
            }
          };
          const builder = {
            eq(column: string, value: string) {
              filters.push([column, value]);
              return builder;
            },
            then: <A, B>(ok: (v: Awaited<ReturnType<typeof run>>) => A, ko?: (e: unknown) => B) =>
              run().then(ok, ko),
          };
          return builder;
        },
      }),
    }),
  } as unknown as SupabaseClient<Database>;
  return {
    client,
    readCount: () => reads,
    /** Tamanho de cada consulta de cópias, na ordem em que foram feitas. */
    queries,
    /** Erros devolvidos pelas próximas consultas de cópias. */
    failures,
    peakQueries: () => peak,
  };
}
