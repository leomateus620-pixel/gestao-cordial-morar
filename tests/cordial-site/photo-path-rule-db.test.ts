import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const migration = new URL(
  "../../drizzle/migrations/0158_site_photo_path_rule.sql",
  import.meta.url,
);

/** Minimal stand-ins carrying the exact rule text the migration rewrites. */
const fixture = `
CREATE TABLE public.property_images (id serial PRIMARY KEY, property_id int NOT NULL, storage_path text NOT NULL);
CREATE VIEW public.cordial_site_legacy_photo_media WITH (security_invoker=true) AS
  SELECT i.id, i.property_id FROM public.property_images i
  WHERE i.storage_path !~ '(^https?:|\\.\\.)'
    AND NOT EXISTS (SELECT 1 FROM public.property_images other
      WHERE other.property_id = i.property_id AND other.storage_path ~ '(^https?:|\\.\\.)');
CREATE VIEW public.morar_site_legacy_photo_media WITH (security_invoker=true) AS
  SELECT * FROM public.cordial_site_legacy_photo_media WHERE true
  UNION ALL SELECT i.id, i.property_id FROM public.property_images i
  WHERE false AND i.storage_path !~ '(^https?:|\\.\\.)';
CREATE FUNCTION public.owned_photo_capture(_property uuid, _brand text, _new_destination boolean DEFAULT false)
RETURNS text LANGUAGE plpgsql AS $$ BEGIN RETURN 'i.storage_path !~ ''(^https?:|\\.\\.)'''; END $$;
CREATE FUNCTION public.cordial_site_prepare_video(_video_id uuid)
RETURNS boolean LANGUAGE plpgsql AS $$ BEGIN RETURN 'x/full...mp4' ~ '(^https?:|\\.\\.)'; END $$;
INSERT INTO public.property_images(property_id, storage_path) VALUES
  (1, 'p/originais/a-full...jpg'), (1, 'p/originais/b-foto.jpg'),
  (2, 'p/../outro/c.jpg'), (2, 'p/originais/d.jpg'),
  (3, 'https://fora.example/e.jpg'), (3, 'p/originais/f.jpg'),
  (4, '../g.jpg'), (5, 'p/originais/..');
`;
const visible = async (db: PGlite) =>
  (
    await db.query<{ property_id: number; n: number }>(
      "SELECT property_id, count(*)::int n FROM public.cordial_site_legacy_photo_media GROUP BY 1 ORDER BY 1",
    )
  ).rows;

test("nome de arquivo com pontos seguidos libera a galeria; pasta '..' e URL continuam bloqueando", async () => {
  const db = new PGlite();
  await db.exec(fixture);
  assert.deepEqual(await visible(db), [], "a regra antiga escondia a galeria inteira");
  await db.exec(await readFile(migration, "utf8"));
  assert.deepEqual(await visible(db), [{ property_id: 1, n: 2 }]);
  const morar = await db.query<{ n: number }>(
    "SELECT count(*)::int n FROM public.morar_site_legacy_photo_media",
  );
  assert.equal(morar.rows[0]?.n, 2);
  const video = await db.query<{ blocked: boolean }>(
    "SELECT public.cordial_site_prepare_video(gen_random_uuid()) blocked",
  );
  assert.equal(video.rows[0]?.blocked, false);
  const options = await db.query<{ n: number }>(
    "SELECT count(*)::int n FROM pg_class WHERE relname LIKE '%_site_legacy_photo_media' AND reloptions::text LIKE '%security_invoker=true%'",
  );
  assert.equal(options.rows[0]?.n, 2);
});

test("a migração falha se algum objeto não tiver a regra esperada", async () => {
  const db = new PGlite();
  await db.exec(fixture.replace("RETURN 'x/full...mp4' ~ '(^https?:|\\.\\.)'", "RETURN false"));
  await assert.rejects(db.exec(await readFile(migration, "utf8")), /Regra de caminho não encontrada/);
});
