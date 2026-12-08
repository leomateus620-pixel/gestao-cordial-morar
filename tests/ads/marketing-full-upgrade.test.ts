import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { admin, createAuthorizationFixture, secretary } from "./authorization-fixture";

const bianca = "b06a522f-65b4-4e2a-8bb4-e9e1f0675b75";
const migration = (file: string) =>
  readFile(new URL(`../../drizzle/migrations/${file}.sql`, import.meta.url), "utf8");

test("Bianca can administer Marketing in each assigned brand and the direct RPC keeps spend scoped", async () => {
  const db = await createAuthorizationFixture();
  try {
    await db.query("INSERT INTO auth.users VALUES ($1)", [bianca]);
    await db.query("INSERT INTO user_roles VALUES ($1, 'secretaria')", [bianca]);
    await db.query("INSERT INTO user_agencies VALUES ($1, 'cordial'), ($1, 'morar')", [bianca]);
    await db.exec("ALTER TYPE app_role ADD VALUE 'atendimentos_viewer'");
    await db.exec(`
      CREATE FUNCTION public.is_atendimentos_viewer() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
        SELECT public.has_role(auth.uid(),'atendimentos_viewer')
      $$;
      ALTER TABLE marketing_campaigns ADD COLUMN provider_state jsonb;
      ALTER TABLE marketing_daily_metrics ADD COLUMN attributed_leads numeric, ADD COLUMN conversion_event text;
      CREATE FUNCTION public.ads_period_coverage(uuid, date, date) RETURNS text LANGUAGE sql AS $$ SELECT 'complete'::text $$;
    `);
    for (const file of [
      "0048_meta_ad_commands",
      "0054_meta_scoped_management_grants",
      "0061_marketing_full_grant",
      "0146_meta_ad_pause_intents",
      "0147_marketing_financial_scope",
    ])
      await db.exec(await migration(file));
    const capabilities = async (actor: string, brand: string) =>
      (
        await db.query<{
          reports: boolean;
          billing: boolean;
          edit: boolean;
          integrations: boolean;
          admin: boolean;
        }>(
          `SELECT marketing_actor_can_act($1,'financial_report',$2) reports,
          marketing_actor_can_act($1,'read_ad_billing',$2) billing,
          marketing_actor_can_act($1,'manage_all_manual',$2) edit,
          marketing_actor_can_act($1,'manage_connection',$2) integrations,
          has_role($1,'admin') admin`,
          [actor, brand],
        )
      ).rows[0];
    const granted = { reports: true, billing: true, edit: true, integrations: false, admin: false };
    for (const brand of ["cordial", "morar"])
      assert.deepEqual(await capabilities(bianca, brand), granted);
    assert.deepEqual(await capabilities(secretary, "cordial"), {
      reports: false,
      billing: false,
      edit: false,
      integrations: false,
      admin: false,
    });
    for (const [agency, external, cost] of [
      ["cordial", "1000000001", 31],
      ["morar", "1000000002", 54],
    ]) {
      const connection = (
        await db.query<{ id: string }>(
          "INSERT INTO ad_platform_connections(user_id, platform, imobiliaria, external_account_id) VALUES ($1,'google',$2,$3) RETURNING id",
          [admin, agency, external],
        )
      ).rows[0].id;
      const account = (
        await db.query<{ id: string }>(
          "INSERT INTO ad_accounts(connection_id,platform,external_account_id,currency,timezone) VALUES ($1,'google',$2,'BRL','America/Sao_Paulo') RETURNING id",
          [connection, external],
        )
      ).rows[0].id;
      const campaign = (
        await db.query<{ id: string }>(
          `INSERT INTO marketing_campaigns(user_id,imobiliaria,nome,canal,objetivo,data_inicio,data_fim,platform,connection_id,ad_account_id,external_account_id,external_campaign_id)
          VALUES($1,$2,'Pesquisa','Google','Leads','2026-10-01','2026-10-31','google',$3,$4,$5,'1001') RETURNING id`,
          [admin, agency, connection, account, external],
        )
      ).rows[0].id;
      await db.query(
        "INSERT INTO marketing_daily_metrics(campaign_id,user_id,data,spend,metric_source) VALUES ($1,$2,'2026-10-01',$3,'synced')",
        [campaign, admin, cost],
      );
    }
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [bianca]);
    const snapshots = async (agency: string | null) => {
      const result = await db.query<{
        meta: { financial_visible: boolean; items: Array<{ investimento: number | null }> };
        google: { items: Array<{ metrics: { cost: string | null } }> };
      }>(
        `SELECT public.marketing_campaigns_safe(p_imobiliaria=>$1, p_platform=>'meta') meta,
          public.google_marketing_overview($1,NULL,'2026-10-01','2026-10-31',NULL,NULL,1,25,'name_asc') google`,
        [agency],
      );
      return result.rows[0];
    };
    assert.equal((await snapshots(null)).meta.financial_visible, true);
    // Retain brand access but revoke its financial grant.
    await db.query("DELETE FROM marketing_action_grants WHERE user_id=$1 AND imobiliaria='morar'", [
      bianca,
    ]);
    const cordial = await snapshots("cordial");
    const morar = await snapshots("morar");
    const all = await snapshots(null);
    assert.equal(cordial.meta.items[0].investimento, 99123);
    assert.equal(Number(cordial.google.items[0].metrics.cost), 31);
    assert.equal(morar.meta.items[0].investimento, null);
    assert.equal(morar.google.items[0].metrics.cost, null);
    assert.ok(all.meta.items.every((item) => item.investimento === null));
    assert.ok(all.google.items.every((item) => item.metrics.cost === null));
    await db.exec("SET ROLE authenticated");
    try {
      await assert.rejects(db.query("SELECT * FROM meta_ad_pause_intents"), /permission denied/);
    } finally {
      await db.exec("RESET ROLE");
    }
    await db.query("INSERT INTO user_roles VALUES ($1, 'atendimentos_viewer')", [admin]);
    assert.deepEqual(await capabilities(admin, "cordial"), {
      reports: false,
      billing: false,
      edit: false,
      integrations: false,
      admin: true,
    });
  } finally {
    await db.close();
  }
});
