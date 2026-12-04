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
  let reads = 0;
  const client = {
    storage: {
      getBucket: async () => ({ data: sizes.rows[0] }),
      from: () => ({
        download: async (path: string) => {
          reads++;
          const bytes = photos.get(path);
          return { data: bytes && new Blob([new Uint8Array(bytes)]) };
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
        in: async (_: string, ids: string[]) => ({
          data: (
            await db.query(
              "SELECT * FROM inspection_pdf_photo_copies WHERE media_id=ANY($1::uuid[])",
              [ids],
            )
          ).rows,
        }),
      }),
    }),
  } as unknown as SupabaseClient<Database>;
  return { client, readCount: () => reads };
}
