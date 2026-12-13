import type { MarketingCampaign, MarketingDailyMetric } from "@/types/marketing";
import type { DateRange } from "@/services/marketing-insights";
import type {
  GoogleMarketingCampaign,
  GoogleMarketingOverview,
  GoogleMetricTotals,
  GoogleMarketingQuery,
} from "./google-overview.types";
import { aggregateWindow, preciseSum, quotient } from "./analytics";
import { inWindow, mergeWindows } from "./campaign-page";
import { periodBlocks, validateMarketingPeriod } from "./period-control";

const numeric = (value: string | null | undefined) => (value == null ? undefined : Number(value));
export function googleCampaign(
  c: GoogleMarketingCampaign,
  range: DateRange,
  financial: boolean,
): MarketingCampaign {
  const dailyMetrics: MarketingDailyMetric[] = (c.dailySeries ?? []).map(({ date, metrics }) => ({
    date,
    leads: 0,
    views: 0,
    accesses: 0,
    clicks: numeric(metrics.clicks) ?? 0,
    impressions: numeric(metrics.impressions),
    conversions: numeric(metrics.conversions),
    attributedLeads: numeric(metrics.attributedLeads),
    ...(financial ? { spend: numeric(metrics.cost) } : {}),
  }));
  return {
    id: c.id,
    name: c.name,
    imobiliaria: c.agency,
    externalAccountId: c.accountId,
    accountTimezone: c.timezone,
    platform: "google",
    currency: c.currency,
    channel: "Google",
    objective: "Visitas",
    status: c.status as MarketingCampaign["status"],
    startDate: c.dataInicio,
    endDate: c.dataFim,
    lastSyncedAt: c.lastCollectedAt,
    investment: null,
    costPerLead: null,
    financialVisible: financial,
    leads: 0,
    clicks: numeric(c.metrics.clicks) ?? 0,
    views: 0,
    accesses: 0,
    impressions: numeric(c.metrics.impressions) ?? 0,
    conversionRate: 0,
    dailyMetrics,
    // A "complete" item has provider rows. Some RPC responses omit the detail when
    // the account unit is unknown. Only the explicit "empty" state certifies zero.
    collectionCoverage:
      c.coverage === "empty" && !dailyMetrics.length
        ? "complete"
        : c.coverage === "complete" && !dailyMetrics.length
          ? "unavailable"
          : c.coverage === "empty"
            ? "partial"
            : c.coverage,
    collectionRange: range,
    createdAt: c.dataInicio,
    updatedAt: c.lastCollectedAt ?? c.dataInicio,
    locationBreakdown: [],
    bestLocation: "",
    notes: "",
    diagnosis: "",
    responsiblePerson: "",
  };
}
type Reader = (query: GoogleMarketingQuery) => Promise<GoogleMarketingOverview>;
export async function readGoogleInventory(input: GoogleMarketingQuery, load: Reader) {
  const query = { ...input, pageSize: 100 };
  const result = await load({ ...query, page: 1 });
  const items = [...result.items];
  let page = 1;
  while (items.length < result.total) {
    const next = await load({ ...query, page: ++page });
    if (next.total !== result.total || !next.items.length)
      throw new Error("Leitura Google incompleta.");
    items.push(...next.items);
  }
  if (items.length !== result.total || new Set(items.map((c) => c.id)).size !== items.length)
    throw new Error("Campanhas Google inconsistentes.");
  return { ...result, items };
}
const decimal = (value: number | null) => (value == null ? null : String(value));
function fromRows(rows: MarketingDailyMetric[]): GoogleMetricTotals {
  const sum = (key: "spend" | "conversions" | "clicks" | "impressions" | "attributedLeads") =>
    rows.every((d) => d[key] != null) ? preciseSum(rows.map((d) => d[key])) : null;
  const cost = sum("spend"),
    clicks = sum("clicks"),
    impressions = sum("impressions"),
    conversions = sum("conversions");
  return {
    cost: decimal(cost),
    clicks: decimal(clicks),
    impressions: decimal(impressions),
    conversions: decimal(conversions),
    attributedLeads: decimal(sum("attributedLeads")),
    ctr: decimal(quotient(clicks == null ? null : 100 * clicks, impressions)),
    cpc: decimal(quotient(cost, clicks)),
    costPerConversion: decimal(quotient(cost, conversions)),
  };
}
// Google omits zero days. Only an explicit complete/empty coverage response confirms a
// campaign without observations. Daily gaps stay null even when the account was collected.
export async function googleAnalysis(
  query: GoogleMarketingQuery,
  financial: boolean,
  load: Reader,
): Promise<GoogleMarketingOverview> {
  const { previous, analysis: _analysis, history, observed, selectedId, ...filters } = query;
  const range = { since: query.since, until: query.until };
  const fetchRange = (window: DateRange) => {
    const issue = validateMarketingPeriod(window.since, window.until);
    if (issue) throw new Error(issue);
    return readGoogleInventory({ ...filters, ...window }, load);
  };
  const [initial, prior] = await Promise.all([
    fetchRange(range),
    previous && !history ? fetchRange(previous) : null,
  ]);
  let current = range;
  let campaigns = initial.items.map((c) => googleCampaign(c, current, financial));
  const raw = new Map(initial.items.map((c) => [c.id, c]));
  if (history === "all" && initial.items.length) {
    const whole = {
      since: initial.items.reduce(
        (first, c) => (c.dataInicio < first ? c.dataInicio : first),
        current.until,
      ),
      until: current.until,
    };
    const blocks = [];
    for (const part of periodBlocks(whole)) {
      const data = await fetchRange(part);
      for (const item of data.items)
        if (!raw.has(item.id)) throw new Error("Escopo Google alterado durante a consulta.");
      if (data.items.length !== initial.items.length)
        throw new Error("Escopo Google alterado durante a consulta.");
      const items = data.items
        .map((c) => googleCampaign(c, part, financial))
        .filter((c) => inWindow(c, part));
      blocks.push({ items, range: part, financial });
    }
    const combined = mergeWindows(blocks, whole);
    current = combined.range;
    campaigns = combined.items;
  }
  const match = (r: DateRange) => (c: MarketingCampaign) =>
    inWindow(c, r) && (!observed || c.dailyMetrics.length > 0);
  const list = campaigns.filter(match(current));
  const analytics = {
    current: aggregateWindow(list, current, financial),
    previous:
      prior && previous
        ? aggregateWindow(
            prior.items.map((c) => googleCampaign(c, previous, financial)).filter(match(previous)),
            previous,
            financial,
          )
        : null,
  };
  const all = list.map((c) => {
    const item = raw.get(c.id)!;
    if (!history) return item;
    const coverage: GoogleMarketingCampaign["coverage"] =
      c.collectionCoverage === "complete"
        ? c.dailyMetrics.length
          ? "complete"
          : "empty"
        : c.dailyMetrics.length
          ? "partial"
          : "unavailable";
    return {
      ...item,
      coverage,
      metrics: fromRows(c.dailyMetrics),
      dailySeries: c.dailyMetrics.length
        ? c.dailyMetrics.map((d) => ({ date: d.date, metrics: fromRows([d]) }))
        : null,
    };
  });
  // For a multi-block read the RPC sort applied only inside the block. Sort again globally.
  const key = (
    {
      cost_desc: "cost",
      impressions_desc: "impressions",
      clicks_desc: "clicks",
      conversions_desc: "conversions",
      ctr_desc: "ctr",
      cpc_desc: "cpc",
      cost_per_conversion_desc: "costPerConversion",
    } as Record<string, keyof GoogleMetricTotals>
  )[query.sort ?? ""];
  if (key && history)
    all.sort(
      (a, b) =>
        (numeric(b.metrics[key]) ?? -Infinity) - (numeric(a.metrics[key]) ?? -Infinity) ||
        a.id.localeCompare(b.id),
    );
  const total = all.length,
    pageSize = query.pageSize ?? 25;
  const selected = selectedId ? all.findIndex((row) => row.id === selectedId) : -1;
  const page =
    selected >= 0
      ? 1 + Math.floor(selected / pageSize)
      : Math.min(query.page ?? 1, Math.max(1, Math.ceil(total / pageSize)));
  const redact = (m: GoogleMetricTotals) => ({
    ...m,
    cost: null,
    cpc: null,
    costPerConversion: null,
  });
  const items = all.slice((page - 1) * pageSize, page * pageSize).map((c) =>
    financial
      ? c
      : {
          ...c,
          metrics: redact(c.metrics),
          dailySeries: c.dailySeries?.map((d) => ({ ...d, metrics: redact(d.metrics) })) ?? null,
        },
  );
  const summary = analytics.current.totals;
  const coverage: GoogleMarketingOverview["coverage"] = !total
    ? "unavailable"
    : summary.complete === total
      ? summary.observed
        ? "complete"
        : "empty"
      : summary.observed
        ? "partial"
        : initial.coverage;
  // Legacy fields must use the same selected inventory as the chart. Rebuild them
  // after a date, observed-only or all-history cut. Preserve the single-account contract.
  const single =
    !!initial.currency &&
    !!initial.timezone &&
    new Set(list.map((c) => [c.imobiliaria, c.externalAccountId].join("/"))).size === 1;
  const rows = single ? list.flatMap((c) => c.dailyMetrics) : [];
  const byDate = new Map<string, MarketingDailyMetric[]>();
  for (const row of rows) {
    if (!byDate.has(row.date)) byDate.set(row.date, []);
    byDate.get(row.date)!.push(row);
  }
  const series = rows.length
    ? [...byDate]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, values]) => ({ date, metrics: fromRows(values) }))
    : null;
  return {
    ...initial,
    summary: fromRows(rows),
    series,
    scope: { ...initial.scope, ...current },
    page,
    pageSize,
    total,
    items,
    analytics,
    coverage,
    activeCampaigns: summary.active,
  };
}
