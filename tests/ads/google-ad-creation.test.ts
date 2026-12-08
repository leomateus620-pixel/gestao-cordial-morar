import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { admin, createAuthorizationFixture, secretary } from "./authorization-fixture";

const bianca = "b06a522f-65b4-4e2a-8bb4-e9e1f0675b75";
const sql = (name: string) =>
  readFile(new URL(`../../drizzle/migrations/${name}.sql`, import.meta.url), "utf8");

test("Google drafts are brand-scoped and a locked revision can be sent only once", async () => {
  const db = await createAuthorizationFixture();
  try {
    await db.query("INSERT INTO auth.users VALUES ($1)", [bianca]);
    await db.query("INSERT INTO user_roles VALUES ($1,'secretaria')", [bianca]);
    await db.query("INSERT INTO user_agencies VALUES ($1,'cordial'),($1,'morar')", [bianca]);
    await db.exec("ALTER TYPE app_role ADD VALUE 'atendimentos_viewer'");
    await db.exec(`
      CREATE SCHEMA storage;
      CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
      CREATE TABLE storage.objects(bucket_id text);
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
      GRANT USAGE ON SCHEMA storage TO authenticated;
      GRANT SELECT ON storage.objects TO authenticated;
      CREATE POLICY permissive_fixture ON storage.objects FOR SELECT TO authenticated USING(true);
      INSERT INTO storage.objects VALUES ('google-ad-drafts'), ('other');
      CREATE FUNCTION public.is_atendimentos_viewer() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
        SELECT public.has_role(auth.uid(),'atendimentos_viewer')
      $$;
    `);
    for (const name of [
      "0048_meta_ad_commands",
      "0054_meta_scoped_management_grants",
      "0061_marketing_full_grant",
      "0146_meta_ad_pause_intents",
      "0149_google_ad_creation",
    ])
      await db.exec(await sql(name));
    const connection = (
      await db.query<{ id: string }>(
        "INSERT INTO ad_platform_connections(user_id,platform,imobiliaria,external_account_id) VALUES($1,'google','cordial','1234567890') RETURNING id",
        [admin],
      )
    ).rows[0].id;
    const save = (actor: string, brand = "cordial", id?: string, revision?: number) =>
      db.query<{ id: string; revision: number }>(
        "SELECT * FROM google_ad_save_draft($1,$2,$3,'1234567890',$4,$5,'{}')",
        [actor, connection, brand, id ?? null, revision ?? null],
      );
    await assert.rejects(save(secretary), /forbidden/);
    await assert.rejects(save(bianca, "morar"), /forbidden/);
    const first = (await save(bianca)).rows[0];
    const next = (await save(bianca, "cordial", first.id, first.revision)).rows[0];
    const claim = (version: number, nonce: string) =>
      db.query<{ id: string | null }>("SELECT google_ad_begin_creation($1,$2,$3,$4) id", [
        bianca,
        first.id,
        version,
        nonce,
      ]);
    await assert.rejects(claim(first.revision, randomUUID()), /revision conflict/);
    const nonce = randomUUID();
    assert.equal((await claim(next.revision, nonce)).rows[0].id, nonce);
    assert.equal((await claim(next.revision, randomUUID())).rows[0].id, null);
    await assert.rejects(save(bianca, "cordial", next.id, next.revision), /revision conflict/);
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [bianca]);
    await db.exec("SET ROLE authenticated");
    try {
      const connections = await db.query(
        "SELECT id FROM ad_connections_public() WHERE platform='google'",
      );
      assert.deepEqual(connections.rows, [{ id: connection }]);
      await assert.rejects(db.query("SELECT id FROM google_ad_drafts"), /permission denied/);
      await assert.rejects(db.query("SELECT id FROM google_ad_commands"), /permission denied/);
      assert.deepEqual((await db.query("SELECT bucket_id FROM storage.objects")).rows, [
        { bucket_id: "other" },
      ]);
    } finally {
      await db.exec("RESET ROLE");
    }
  } finally {
    await db.close();
  }
});
