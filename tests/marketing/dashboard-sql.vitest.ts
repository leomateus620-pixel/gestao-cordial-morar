import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";
import { googleCoverageReader, type MarketingQuery } from "@/lib/marketing/marketing.functions";
import { readDashboard } from "@/lib/marketing/campaign-page";
import { marketingCampaignDto, type CampaignRow } from "@/lib/marketing/marketing.dto";
import {
  googleOverviewQuerySchema,
  readGooglePage,
} from "@/lib/marketing/google-overview.functions";
import { googleAnalysis } from "@/lib/marketing/google-analysis";

const sql = (file: string) =>
  readFile(new URL("../../drizzle/migrations/" + file + ".sql", import.meta.url), "utf8");

it("0141 + 0145 + 0147 • reproduz o traço em BRL e concilia com cobertura Google antes da paginação", async () => {
  const db = new PGlite();
  try {
    // Isolated test doubles for identity and grants. The three functions under test are
    // read directly from the active Drizzle migrations without changes.
    await db.exec(`
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT null::uuid $$;
    CREATE FUNCTION public.is_meta_reviewer() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
    CREATE FUNCTION public.marketing_can_read(agency text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT agency='cordial' $$;
    CREATE FUNCTION public.marketing_can_act(action text,agency text DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE AS $$
      SELECT action='read_metrics' OR (agency='cordial' AND current_setting('test.spend',true)='yes') $$;
    SET test.spend='yes';
    CREATE TABLE ad_platform_connections(id uuid PRIMARY KEY,platform text,imobiliaria text,external_account_id text);
    CREATE TABLE ad_accounts(id uuid PRIMARY KEY,connection_id uuid,platform text,external_account_id text,currency text,timezone text,name text);
    CREATE TABLE marketing_campaigns(
      id uuid PRIMARY KEY,nome text,status text,imobiliaria text,external_account_id text,last_synced_at timestamptz,
      updated_at timestamptz DEFAULT now(),ad_account_id uuid,connection_id uuid,platform text,data_inicio date,data_fim date,
      user_id uuid,canal text,objetivo text,responsavel text,observacoes text,diagnostico text,referencia_url text,leads_esperados int,
      created_at timestamptz DEFAULT now(),external_campaign_id text,investimento numeric DEFAULT 90001.01,sync_status text DEFAULT 'synced',
      sync_error text,period_insights jsonb,provider_state jsonb DEFAULT '{}'
    );
    CREATE TABLE marketing_daily_metrics(
      campaign_id uuid,data date,spend numeric,impressions numeric,clicks int,conversions numeric,metric_source text,
      id uuid DEFAULT gen_random_uuid(),user_id uuid,accesses int,views int,leads int,ctr numeric,cpc numeric,cpm numeric,
      investimento numeric,landing_page_views int,lead_action_type text,conversion_event text,attributed_leads numeric
    );
    CREATE TABLE ad_sync_jobs(campaign_id uuid,range_start date,range_end date,status text);
    INSERT INTO ad_platform_connections VALUES (md5('g')::uuid,'google','cordial','1234567890'),(md5('m')::uuid,'meta','cordial','123456789');
    INSERT INTO ad_accounts SELECT id,id,platform,external_account_id,'BRL','America/Sao_Paulo',platform FROM ad_platform_connections;
    INSERT INTO marketing_campaigns(id,nome,status,imobiliaria,platform,connection_id,ad_account_id,data_inicio,data_fim,external_account_id,canal,objetivo)
      SELECT ('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'Campanha '||n,CASE WHEN n IN (1,38,46) THEN 'Ativa' ELSE 'Pausada' END,
       'cordial',a.platform,a.id,a.id,'2024-11-01','2024-12-31',a.external_account_id,a.platform,'Visitas'
      FROM generate_series(1,46) n JOIN ad_accounts a ON a.platform=CASE WHEN n<=42 THEN 'meta' ELSE 'google' END;
    INSERT INTO ad_sync_jobs SELECT id,'2024-11-01','2024-12-12','done' FROM marketing_campaigns;
    INSERT INTO marketing_daily_metrics(campaign_id,data,spend,leads,conversions,clicks,metric_source)
     VALUES('10000000-0000-4000-8000-000000000001'::uuid,'2024-12-01',185.89,65,61,489,'synced'),
           ('10000000-0000-4000-8000-000000000038'::uuid,'2024-12-12',195.34,2,1,250,'synced'),
           ('10000000-0000-4000-8000-000000000046'::uuid,'2024-12-12',473.05,0,44.509588,778,'synced');
  `);
    const coverage = (await sql("0141_cordial_ads_inventory_and_periods"))
      .split("--> statement-breakpoint")
      .find((block) => block.includes("FUNCTION public.ads_period_coverage("));
    await db.exec(coverage!);
    await db.exec(await sql("0145_cordial_meta_summary_coverage"));
    await db.exec(await sql("0147_marketing_financial_scope"));
    const range = { since: "2024-12-01", until: "2024-12-12" };
    const q = { ...range, imobiliaria: "cordial" as const, analysis: true };
    const read = async (input: MarketingQuery) => {
      const { rows } = await db.query<{
        result: {
          items: CampaignRow[];
          total: number;
          financial_visible: boolean;
          summary: { current: { spend: number | null; currencies: string[] } };
        };
      }>("SELECT marketing_campaigns_safe($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) result", [
        input.imobiliaria ?? null,
        input.since ?? null,
        input.until ?? null,
        input.page ?? 1,
        input.pageSize ?? 25,
        input.search ?? null,
        input.platform ?? null,
        input.status ?? null,
        input.campaignId ?? null,
        input.accountId ?? null,
      ]);
      const r = rows[0].result;
      return {
        items: r.items.map((item) => marketingCampaignDto(item, r.financial_visible)),
        total: r.total,
        financialVisible: r.financial_visible,
        page: input.page ?? 1,
        pageSize: input.pageSize ?? 25,
        legacy: r.summary.current,
      };
    };
    const client = {
      rpc: async (name: string, input: Record<string, unknown>) => {
        expect(name).toBe("google_marketing_overview");
        const { rows } = await db.query<{ result: unknown }>(
          "SELECT google_marketing_overview($1,$2,$3,$4,$5,$6,$7,$8,$9) result",
          Object.values(input),
        );
        return { data: rows[0].result, error: null };
      },
    };
    const google = googleCoverageReader(client, false);
    const before = await read(q);
    expect(before.legacy).toMatchObject({ spend: null, currencies: ["BRL"] });
    expect((await read({ ...q, platform: "meta" })).legacy.spend).toBe(381.23);
    expect(await google(q, range, true)).toHaveLength(4);
    const page = await readDashboard(q, read, google);
    const current = page.analytics!.current;
    expect(page.total).toBe(46);
    expect(page.items).toHaveLength(25);
    expect(current.totals).toMatchObject({
      spend: 854.28,
      leads: 67,
      conversions: 44.509588,
      active: 3,
      complete: 46,
    });
    expect(current.totals.cpl).toBeCloseTo(381.23 / 67, 8);
    expect(current.daily.at(-1)).toMatchObject({ spend: 668.39, conversions: 44.509588 });
    expect(current.daily[5].spend).toBeNull();
    expect(
      (await readDashboard({ ...q, page: 2, pageSize: 10, sort: "spend" }, read, google)).analytics,
    ).toEqual(page.analytics);
    const standalone = await googleAnalysis({ agency: "cordial", ...range }, true, (input) =>
      readGooglePage(client, googleOverviewQuerySchema.parse(input), true),
    );
    expect(standalone.analytics!.current.totals).toMatchObject({
      campaigns: 4,
      spend: 473.05,
      conversions: 44.509588,
      clicks: 778,
    });
    expect(standalone.items.filter((item) => item.coverage === "empty")).toHaveLength(3);
    await db.exec(
      "update ad_sync_jobs set status='error' where campaign_id='10000000-0000-4000-8000-000000000044'::uuid",
    );
    expect((await readDashboard(q, read, google)).analytics!.current.totals).toMatchObject({
      state: "partial",
      spend: 854.28,
      complete: 45,
    });
    await db.exec("SET test.spend='no'");
    const hidden = await readDashboard(q, read, google);
    expect(hidden.analytics!.current.totals).toMatchObject({
      state: "restricted",
      spend: null,
      cpl: null,
      leads: 67,
    });
    expect(JSON.stringify(hidden)).not.toMatch(/473\.05|185\.89|381\.23|854\.28|90001\.01/);
  } finally {
    await db.close();
  }
});
