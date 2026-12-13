import { readDashboard } from "../../src/lib/marketing/campaign-page";
import { googleAnalysis } from "../../src/lib/marketing/google-analysis";
import { preciseSum, quotient } from "../../src/lib/marketing/analytics";
import type { MarketingQuery } from "../../src/lib/marketing/marketing.functions";
import type {
  GoogleMarketingQuery,
  GoogleMetricTotals,
} from "../../src/lib/marketing/google-overview.types";
import type { MarketingCampaign, MarketingDailyMetric } from "../../src/types/marketing";

const within = (c: MarketingCampaign, since: string, until: string) => ({
  ...c,
  collectionRange: { since, until },
  dailyMetrics: c.dailyMetrics.filter((d) => d.date >= since && d.date <= until),
});
export function fixtureDashboard(
  campaigns: MarketingCampaign[],
  q: MarketingQuery,
  financial: boolean,
  today?: string,
) {
  return readDashboard(
    q,
    async (input) => {
      const page = input.page ?? 1,
        pageSize = input.pageSize ?? 25,
        since = input.since ?? "1900-01-01",
        until = input.until ?? "2999-01-01";
      const rows = campaigns
        .filter(
          (c) =>
            (!input.imobiliaria || c.imobiliaria === input.imobiliaria) &&
            (!input.platform || (c.platform ?? "manual") === input.platform) &&
            (!input.accountId || c.externalAccountId === input.accountId) &&
            (!input.status || c.status === input.status) &&
            (!input.search || c.name.toLowerCase().includes(input.search.toLowerCase())) &&
            c.startDate <= until &&
            c.endDate >= since,
        )
        .sort((a, b) => b.startDate.localeCompare(a.startDate) || a.id.localeCompare(b.id));
      return {
        financialVisible: financial,
        total: rows.length,
        page,
        pageSize,
        items: rows
          .slice((page - 1) * pageSize, page * pageSize)
          .map((c) => within(c, since, until)),
      };
    },
    async (_, range) =>
      campaigns
        .filter((c) => c.platform === "google")
        .map((c) => within(c, range.since, range.until)),
    today,
  );
}

export function fixtureGoogle(
  campaigns: MarketingCampaign[],
  q: GoogleMarketingQuery,
  financial: boolean,
) {
  const label = (n: number | null) => (n == null ? null : String(n));
  const totals = (rows: MarketingDailyMetric[]): GoogleMetricTotals => {
    const cost = financial ? preciseSum(rows.map((d) => d.spend)) : null;
    const clicks = preciseSum(rows.map((d) => d.clicks)),
      impressions = preciseSum(rows.map((d) => d.impressions));
    const conversions = preciseSum(rows.map((d) => d.conversions));
    return {
      cost: label(cost),
      clicks: label(clicks),
      impressions: label(impressions),
      conversions: label(conversions),
      ctr: label(quotient((clicks ?? 0) * 100, impressions)),
      cpc: label(quotient(cost, clicks)),
      costPerConversion: label(quotient(cost, conversions)),
    };
  };
  return googleAnalysis(q, financial, async (input) => {
    const { since, until, page = 1, pageSize = 25, sort = "name_asc" } = input;
    const list = campaigns
      .filter(
        (c) =>
          c.platform === "google" &&
          (!input.agency || c.imobiliaria === input.agency) &&
          (!input.accountId || c.externalAccountId === input.accountId) &&
          (!input.status || c.status === input.status) &&
          (!input.search || c.name.toLowerCase().includes(input.search.toLowerCase())),
      )
      .map((c) => within(c, since, until));
    const rows = list.flatMap((c) => c.dailyMetrics);
    const items = list
      .map((c) => ({
        id: c.id,
        name: c.name,
        agency: c.imobiliaria,
        status: c.status,
        nativeStatus: c.providerState?.nativeStatus ?? null,
        accountId: c.externalAccountId ?? null,
        accountName: "Pesquisa Cordial",
        channelType: "SEARCH",
        channelSubtype: null,
        currency: c.currency ?? null,
        timezone: c.accountTimezone ?? null,
        lastCollectedAt: c.lastSyncedAt ?? null,
        dataInicio: c.startDate,
        dataFim: c.endDate,
        coverage: c.dailyMetrics.length ? ("complete" as const) : ("empty" as const),
        metrics: totals(c.dailyMetrics),
        dailySeries: c.dailyMetrics.length
          ? c.dailyMetrics.map((d) => ({ date: d.date, metrics: totals([d]) }))
          : null,
      }))
      .sort((a, b) =>
        sort === "name_desc"
          ? b.name.localeCompare(a.name)
          : sort === "name_asc"
            ? a.name.localeCompare(b.name)
            : Number(b.metrics.clicks) - Number(a.metrics.clicks),
      );
    return {
      scope: { since, until, agency: input.agency ?? null, accountId: input.accountId ?? null },
      page,
      pageSize,
      sort,
      total: items.length,
      items: items.slice((page - 1) * pageSize, page * pageSize),
      currency: "BRL",
      timezone: "America/Sao_Paulo",
      lastCollectedAt: "2026-12-12T21:00:00Z",
      accountName: "Pesquisa Cordial",
      accounts:
        input.agency === "morar"
          ? []
          : [{ id: "1234567890", name: "Pesquisa Cordial", agency: "cordial" as const }],
      coverage: rows.length ? "complete" : "empty",
      series: rows.length ? rows.map((row) => ({ date: row.date, metrics: totals([row]) })) : null,
      summary: totals(rows),
    };
  });
}
