import type { MarketingCampaign } from "@/types/marketing";
import type { DateRange } from "@/services/marketing-insights";
import type { CampaignPage, MarketingQuery } from "./marketing.functions";
import { aggregateWindow, rankCampaigns, type MarketingAnalytics } from "./analytics";
import { readAllCampaigns } from "./read-all-campaigns";
import { calendarDay, periodBlocks, validateMarketingPeriod } from "./period-control";

export type WindowSource = { items: MarketingCampaign[]; financial: boolean; range: DateRange };
export function restrictCampaign(c: MarketingCampaign): MarketingCampaign {
  return {
    ...c,
    investment: null,
    costPerLead: null,
    diagnosis: "",
    financialVisible: false,
    dailyMetrics: c.dailyMetrics.map((row) => {
      const safe = { ...row };
      delete safe.spend;
      delete safe.cpc;
      delete safe.cpm;
      return safe;
    }),
  };
}
export function inWindow(c: MarketingCampaign, range: DateRange) {
  return c.startDate <= range.until && (!c.endDate || c.endDate >= range.since);
}
export function firstObservation(items: MarketingCampaign[], fallback: string) {
  return items.reduce((first, c) => {
    const date = c.dailyMetrics[0]?.date ?? (!c.platform ? c.startDate : undefined);
    return date && date < first ? date : first;
  }, fallback);
}
/** A campaign can cross many adjacent windows. We only join disjoint daily observations. */
export function mergeWindows(blocks: WindowSource[], whole: DateRange): WindowSource {
  const campaigns = new Map<string, MarketingCampaign>();
  const financial = blocks.every((b) => b.financial);
  for (const block of blocks) {
    for (const c of block.items) {
      const prior = campaigns.get(c.id);
      if (!prior) {
        campaigns.set(c.id, { ...c, dailyMetrics: [...c.dailyMetrics] });
        continue;
      }
      if (
        prior.platform !== c.platform ||
        prior.imobiliaria !== c.imobiliaria ||
        prior.externalAccountId !== c.externalAccountId ||
        prior.currency !== c.currency ||
        prior.accountTimezone !== c.accountTimezone
      )
        throw new Error("O escopo mudou durante a leitura. Tente novamente.");
      prior.dailyMetrics.push(...c.dailyMetrics);
      if (prior.collectionCoverage !== c.collectionCoverage) prior.collectionCoverage = "partial";
      prior.periodAggregate = null;
    }
  }
  const items = [...campaigns.values()].map((c) => {
    c.dailyMetrics.sort((a, b) => a.date.localeCompare(b.date));
    return financial ? c : restrictCampaign(c);
  });
  const range = { ...whole, since: firstObservation(items, whole.until) };
  return {
    range,
    financial,
    items: items.filter((c) => inWindow(c, range)).map((c) => ({ ...c, collectionRange: range })),
  };
}

export function buildCampaignPage(
  current: WindowSource,
  previous: WindowSource | null,
  q: MarketingQuery,
): CampaignPage {
  const financial = current.financial && previous?.financial !== false;
  const eligible = (w: WindowSource) =>
    w.items.filter((c) => inWindow(c, w.range) && (!q.observed || c.dailyMetrics.length > 0));
  const list = eligible(current);
  const analytics: MarketingAnalytics = {
    current: aggregateWindow(list, current.range, financial),
    previous: previous ? aggregateWindow(eligible(previous), previous.range, financial) : null,
  };
  const order =
    q.sort === "spend" &&
    (!financial ||
      !analytics.current.totals.currency ||
      ["timezone", "unknown_currency", "mixed", "restricted"].includes(
        analytics.current.totals.state,
      ))
      ? "name"
      : (q.sort ?? "leads");
  const ranked = rankCampaigns(list, current.range, financial, order);
  const pageSize = q.pageSize ?? 25;
  const page = Math.min(q.page ?? 1, Math.max(1, Math.ceil(list.length / pageSize)));
  const items = ranked
    .slice((page - 1) * pageSize, page * pageSize)
    .map((c) => (financial ? c : restrictCampaign(c)));
  return {
    items,
    analytics,
    financialVisible: financial,
    total: list.length,
    pageSize,
    page,
    order,
  };
}
type PageReader = (request: MarketingQuery) => Promise<CampaignPage>;
export type GoogleCoverageReader = (
  query: MarketingQuery,
  range: DateRange,
  financial: boolean,
) => Promise<MarketingCampaign[]>;
export async function readDashboard(
  q: MarketingQuery,
  read: PageReader,
  readGoogle: GoogleCoverageReader,
  today = calendarDay(),
) {
  const scope: MarketingQuery = {
    imobiliaria: q.imobiliaria,
    accountId: q.accountId,
    platform: q.platform,
    search: q.search,
    status: q.status,
    campaignId: q.campaignId,
  };
  async function windowSource(range: DateRange): Promise<WindowSource> {
    const problem = validateMarketingPeriod(range.since, range.until);
    if (problem) throw new Error(problem);
    const page = await readAllCampaigns(read, { ...scope, ...range });
    return withGoogleCoverage(page, scope, range, readGoogle);
  }
  if (q.history === "all") {
    // The existing safe RPC orders by date DESC, ID. Two one-row inventory probes find the
    // oldest authorized campaign without a guessed epoch or direct table access.
    const inventory = { ...scope, until: today, pageSize: 1 };
    const first = await read({ ...inventory, page: 1 });
    if (!first.total)
      return buildCampaignPage(
        { range: { since: today, until: today }, financial: first.financialVisible, items: [] },
        null,
        q,
      );
    const last = first.total === 1 ? first : await read({ ...inventory, page: first.total });
    if (
      last.total !== first.total ||
      !last.items[0] ||
      last.financialVisible !== first.financialVisible
    )
      throw new Error("As campanhas mudaram durante a leitura. Atualize o período.");
    const whole = { since: last.items[0].startDate, until: today };
    const blocks: WindowSource[] = [];
    // At most two ranges in flight. An error rejects the entire read, never a shorter history.
    const ranges = periodBlocks(whole);
    for (let i = 0; i < ranges.length; i += 2)
      blocks.push(...(await Promise.all(ranges.slice(i, i + 2).map(windowSource))));
    return buildCampaignPage(mergeWindows(blocks, whole), null, q);
  }
  const current = { since: q.currentSince ?? q.since ?? "", until: q.until ?? "" };
  const previous = q.previousUntil ? { since: q.since ?? "", until: q.previousUntil } : null;
  const [now, before] = await Promise.all([
    windowSource(current),
    previous ? windowSource(previous) : null,
  ]);
  return buildCampaignPage(now, before, q);
}

/** Use the same campaign-level coverage from the authorized inventory for dashboards and reports. */
export async function withGoogleCoverage(
  page: Pick<CampaignPage, "items" | "financialVisible">,
  scope: MarketingQuery,
  range: DateRange,
  readGoogle: GoogleCoverageReader,
): Promise<WindowSource> {
  if (!page.items.some((c) => c.platform === "google"))
    return { range, items: page.items, financial: page.financialVisible };
  let google: MarketingCampaign[];
  try {
    google = await readGoogle(scope, range, page.financialVisible);
  } catch {
    // Fail closed for this source. No financial value is recovered from a less specific path.
    google = [];
  }
  const indexed = new Map(google.map((c) => [c.id, c]));
  const items = page.items.map((c) => {
    if (c.platform !== "google") return c;
    const entry = indexed.get(c.id);
    if (
      !entry ||
      entry.imobiliaria !== c.imobiliaria ||
      entry.externalAccountId !== c.externalAccountId ||
      entry.currency !== c.currency ||
      entry.accountTimezone !== c.accountTimezone
    ) {
      return {
        ...c,
        dailyMetrics: [],
        investment: null,
        costPerLead: null,
        periodAggregate: null,
        leads: 0,
        clicks: 0,
        impressions: 0,
        views: 0,
        accesses: 0,
        conversionRate: 0,
        syncStatus: "error" as const,
        collectionCoverage: "error" as const,
        collectionRange: range,
      };
    }
    return {
      ...c,
      dailyMetrics: entry.dailyMetrics,
      leads: 0,
      clicks: entry.clicks,
      impressions: entry.impressions,
      collectionCoverage: entry.collectionCoverage,
      collectionRange: range,
      investment: null,
      costPerLead: null,
      periodAggregate: null,
    };
  });
  return { items, range, financial: page.financialVisible };
}
