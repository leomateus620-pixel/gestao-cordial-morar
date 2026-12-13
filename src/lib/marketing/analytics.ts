import type { MarketingCampaign, MarketingDailyMetric } from "@/types/marketing";
import type { DateRange } from "@/services/marketing-insights";
import { addDays, dayCount } from "./period-control";

export type Source = "meta" | "google" | "manual";
export type SpendState =
  | "complete"
  | "empty"
  | "restricted"
  | "partial"
  | "mixed"
  | "unknown_currency"
  | "unavailable"
  | "connection"
  | "timezone";
export type Measures = {
  spend: number | null;
  leads: number | null;
  leadSpend: number | null;
  cpl: number | null;
  clicks: number | null;
  impressions: number | null;
  conversions: number | null;
  googleSpend: number | null;
  costPerConversion: number | null;
  conversations: number | null;
};
export type Point = Measures & {
  date: string;
  observed: boolean;
  leadPartial: boolean;
  partial: boolean;
};
export type Totals = Measures & {
  currency: string | null;
  state: SpendState;
  campaigns: number;
  active: number;
  observed: number;
  complete: number;
  unallocated: number | null;
  leadPartial: boolean;
  conversionPartial: boolean;
  leadCurrency: string | null;
};
export type SourceTotals = Totals & {
  source: Source;
  agency: string;
  account: string | null;
  timezone: string | null;
  missingDates: string[];
};
export type WindowTotals = {
  range: DateRange;
  totals: Totals;
  daily: Point[];
  sources: SourceTotals[];
  leadSource: "meta" | "manual" | null;
  statuses: Record<string, number>;
  lastSync: string | null;
  missing: string[];
};
export type MarketingAnalytics = { current: WindowTotals; previous: WindowTotals | null };
export type CampaignSort = "name" | "leads" | "updated" | "spend" | "clicks";
export const sourceOf = (campaign: MarketingCampaign): Source => campaign.platform ?? "manual";
export function currencyOf(c: MarketingCampaign) {
  const unit = c.currency?.trim().toUpperCase();
  // Only the internal ledger has a fixed unit (marketing_summary_for_period, 0145).
  // A missing unit on an integrated account must never inherit that default.
  if (unit) return /^[A-Z]{3}$/.test(unit) ? unit : null;
  return c.platform ? null : "BRL";
}
export function quotient(value: number | null, count: number | null) {
  return value != null && count != null && count > 0 ? value / count : null;
}
// RPC amounts are already in major units. Use a common fixed precision to add them.
// In particular, a Google amount is never divided by a million a second time.
export function preciseSum(values: readonly (number | null | undefined)[]): number | null {
  let total = 0,
    observed = false;
  for (const value of values) {
    if (value == null) continue;
    if (!Number.isFinite(value)) throw new Error("Valor de campanha inválido.");
    total += Math.round(value * 1_000_000);
    if (!Number.isSafeInteger(total)) throw new Error("Total fora da precisão suportada.");
    observed = true;
  }
  return observed ? total / 1_000_000 : null;
}
function between(day: string, range: DateRange) {
  return day >= range.since && day <= range.until;
}
export function isComplete(c: MarketingCampaign, range: DateRange, observations: number) {
  if (!c.platform) return true;
  const coverageInScope =
    c.collectionRange?.since === range.since && c.collectionRange.until === range.until;
  if (coverageInScope && c.collectionCoverage === "complete") return true;
  if (c.collectionCoverage || c.syncStatus === "error" || c.syncStatus === "partial") return false;
  const exact = c.periodAggregate;
  if (
    !observations &&
    exact?.since === range.since &&
    exact.until === range.until &&
    exact.has_data === false &&
    !exact.reach
  )
    return true;
  const activeDays = dayCount({
    since: c.startDate > range.since ? c.startDate : range.since,
    until: c.endDate && c.endDate < range.until ? c.endDate : range.until,
  });
  return observations > 0 && observations === activeDays;
}

function prepare(c: MarketingCampaign, range: DateRange, financial: boolean) {
  const days = c.dailyMetrics.filter((d) => between(d.date, range));
  if (new Set(days.map((d) => d.date)).size !== days.length)
    throw new Error("Mais de uma observação por campanha e data.");
  const coverage = isComplete(c, range, days.length);
  const knownEmpty = Boolean(c.platform && coverage && !days.length);
  const visible = financial && c.financialVisible !== false;
  const currency = currencyOf(c);
  const amount = (d: MarketingDailyMetric) => (visible ? (d.spend ?? null) : null);
  // Only manual registrations can carry an actual, undated investment. Never distribute
  // it over arbitrary days, or add it to a series of daily postings.
  const hasDaily = days.some((d) => amount(d) != null);
  const manual =
    visible &&
    !c.platform &&
    !hasDaily &&
    c.startDate >= range.since &&
    c.endDate &&
    c.endDate <= range.until
      ? c.investment
      : null;
  const spend = visible ? (knownEmpty ? 0 : (manual ?? preciseSum(days.map(amount)))) : null;
  const missingSpend =
    visible && !knownEmpty && manual == null && (!hasDaily || days.some((d) => amount(d) == null));
  const usable = coverage && !missingSpend && (days.length > 0 || knownEmpty || manual != null);
  const count = (key: "leads" | "clicks" | "impressions" | "conversions") =>
    knownEmpty ? 0 : preciseSum(days.map((day) => day[key]));
  const conversations = preciseSum(
    days.filter((d) => d.conversionEvent === "Conversa iniciada").map((d) => d.conversions),
  );
  return {
    c,
    source: sourceOf(c),
    currency,
    days,
    manual,
    knownEmpty,
    coverage,
    visible,
    usable,
    missingSpend,
    spend,
    leads: count("leads"),
    clicks: count("clicks"),
    impressions: count("impressions"),
    conversions: count("conversions"),
    conversations,
  };
}
type Row = ReturnType<typeof prepare>;

function money(rows: Row[], financial: boolean) {
  const selected = rows.filter((r) => !r.knownEmpty);
  const relevant = selected.length ? selected : rows;
  const currencies = new Set(
    relevant.map((r) => r.currency).filter((unit): unit is string => unit != null),
  );
  const zones = new Set(selected.filter((r) => r.c.platform).map((r) => r.c.accountTimezone));
  const currency = currencies.size === 1 ? [...currencies][0] : null;
  const invalid =
    !financial || rows.some((r) => !r.visible)
      ? "restricted"
      : !rows.length
        ? "unavailable"
        : currencies.size > 1
          ? "mixed"
          : relevant.some((r) => r.currency === null)
            ? "unknown_currency"
            : zones.size > 1 || selected.some((r) => r.source === "google" && !r.c.accountTimezone)
              ? "timezone"
              : null;
  const sum = invalid ? null : preciseSum(rows.map((r) => r.spend));
  const partial = rows.some((r) => !r.usable);
  const state: SpendState =
    invalid ??
    (sum === null
      ? rows.some((r) => r.c.syncStatus === "error" || r.c.collectionCoverage === "error")
        ? "connection"
        : "unavailable"
      : partial
        ? "partial"
        : !selected.length
          ? "empty"
          : "complete");
  // Even a subtotal of zero would imply a confirmed absence of spend.
  return {
    state,
    currency,
    spend: state === "partial" && sum === 0 ? null : sum,
    valid: state === "complete" || state === "empty",
    canSum: !invalid,
  };
}
function totals(rows: Row[], financial: boolean, leadSource: Source | null): Totals {
  const cost = money(rows, financial),
    leadRows = rows.filter((r) => r.source === leadSource);
  const google = rows.filter((r) => r.source === "google");
  const leadCost = money(leadRows, financial),
    googleCost = money(google, financial);
  const leads = preciseSum(leadRows.map((r) => r.leads));
  const conversions = preciseSum(google.map((r) => r.conversions));
  const leadPartial = leadRows.some((r) => !r.coverage || r.leads == null);
  const leadSpend = leadCost.valid && !leadPartial ? leadCost.spend : null;
  const conversionPartial = google.some(
    (r) => !r.coverage || r.conversions == null || r.days.some((d) => d.conversions == null),
  );
  const googleSpend = googleCost.valid && !conversionPartial ? googleCost.spend : null;
  return {
    campaigns: rows.length,
    active: rows.filter((r) => r.c.status === "Ativa").length,
    complete: rows.filter((r) => r.coverage).length,
    observed: rows.filter((r) => r.days.length > 0).length,
    spend: cost.spend,
    state: cost.state,
    currency: cost.currency,
    leadCurrency: leadCost.currency,
    leads,
    leadSpend,
    leadPartial,
    cpl: quotient(leadSpend, leads),
    googleSpend,
    conversions,
    conversionPartial,
    costPerConversion: quotient(googleSpend, conversions),
    conversations: preciseSum(rows.map((r) => r.conversations)),
    clicks: preciseSum(rows.map((r) => r.clicks)),
    impressions: preciseSum(rows.map((r) => r.impressions)),
    unallocated: cost.canSum ? preciseSum(rows.map((r) => r.manual)) : null,
  };
}
type Observation = { row: Row; day: MarketingDailyMetric };
export function aggregateWindow(
  campaigns: MarketingCampaign[],
  range: DateRange,
  financial: boolean,
): WindowTotals {
  if (new Set(campaigns.map((c) => c.id)).size !== campaigns.length)
    throw new Error("Campanha duplicada no recorte.");
  const rows = campaigns.map((c) => prepare(c, range, financial));
  const leadSource = rows.some((r) => r.source === "meta")
    ? "meta"
    : rows.some((r) => r.source === "manual")
      ? "manual"
      : null;
  const summary = totals(rows, financial, leadSource);
  const groups = new Map<string, Row[]>(),
    byDate = new Map<string, Observation[]>();
  const statuses: Record<string, number> = {};
  for (const row of rows) {
    const { c, days, source, currency } = row;
    const key = JSON.stringify([
      source,
      c.imobiliaria,
      c.externalAccountId,
      currency,
      c.accountTimezone,
    ]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
    statuses[c.status] = (statuses[c.status] ?? 0) + 1;
    for (const day of days) {
      if (!byDate.has(day.date)) byDate.set(day.date, []);
      byDate.get(day.date)!.push({ row, day });
    }
  }
  const dates = Array.from({ length: dayCount(range) }, (_, i) => addDays(range.since, i));
  // An observed Google day must not hide a missing day on a contributing Meta account.
  // Entire campaigns with confirmed zero delivery are intentionally exempt.
  const dailyGaps = new Map<string, Set<Source>>();
  const sources = [...groups.values()]
    .map((group) => {
      const { c, source } = group[0];
      const contributing = group.filter((r) => r.days.length);
      const measured = new Set(contributing.flatMap((r) => r.days.map((d) => d.date)));
      const missingDates = contributing.length
        ? dates.filter(
            (date) =>
              !measured.has(date) &&
              contributing.some(
                (r) => date >= r.c.startDate && (!r.c.endDate || date <= r.c.endDate),
              ),
          )
        : [];
      for (const date of missingDates) {
        if (!dailyGaps.has(date)) dailyGaps.set(date, new Set());
        dailyGaps.get(date)!.add(source);
      }
      return {
        missingDates,
        ...totals(group, financial, source === "google" ? null : source),
        source,
        agency: c.imobiliaria,
        account: c.externalAccountId ?? null,
        timezone: c.accountTimezone ?? null,
      };
    })
    .sort(
      (a, b) =>
        a.source.localeCompare(b.source) ||
        a.agency.localeCompare(b.agency) ||
        (a.account ?? "").localeCompare(b.account ?? ""),
    );
  const cost = money(rows, financial);
  const daily = dates.map((date): Point => {
    const gaps = dailyGaps.get(date);
    const observations = byDate.get(date) ?? [];
    const leadRows = observations.filter((o) => o.row.source === leadSource);
    const google = observations.filter((o) => o.row.source === "google");
    const spendOf = (set: Observation[]) =>
      set.every((o) => o.row.visible && o.day.spend != null)
        ? preciseSum(set.map((o) => o.day.spend))
        : null;
    const leads = preciseSum(leadRows.map((o) => o.day.leads)),
      conversions = preciseSum(google.map((o) => o.day.conversions));
    const leadSpend = summary.leadSpend != null ? spendOf(leadRows) : null;
    const googleSpend = summary.googleSpend != null ? spendOf(google) : null;
    return {
      date,
      observed: observations.length > 0,
      partial:
        summary.complete !== summary.campaigns ||
        gaps != null ||
        observations.some((o) => o.row.visible && o.day.spend == null),
      leadPartial: summary.leadPartial || Boolean(leadSource && gaps?.has(leadSource)),
      spend: cost.canSum ? spendOf(observations) : null,
      leads,
      leadSpend,
      cpl: quotient(leadSpend, leads),
      googleSpend,
      conversions,
      costPerConversion: quotient(googleSpend, conversions),
      clicks: preciseSum(observations.map((o) => o.day.clicks)),
      impressions: preciseSum(observations.map((o) => o.day.impressions)),
      conversations: preciseSum(
        observations
          .filter((o) => o.day.conversionEvent === "Conversa iniciada")
          .map((o) => o.day.conversions),
      ),
    };
  });
  return {
    range,
    totals: summary,
    leadSource,
    sources,
    daily,
    statuses,
    lastSync:
      campaigns
        .flatMap((c) => (c.lastSyncedAt ? [c.lastSyncedAt] : []))
        .sort()
        .at(-1) ?? null,
    missing: daily.filter((d) => !d.observed).map((d) => d.date),
  };
}

export function rankCampaigns(
  campaigns: MarketingCampaign[],
  range: DateRange,
  financial: boolean,
  sort: CampaignSort,
) {
  const rows = campaigns.map((c) => prepare(c, range, financial));
  const valid = money(rows, financial);
  const by = sort === "spend" && !valid.canSum ? "name" : sort;
  const names = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });
  return rows
    .sort((a, b) => {
      const order =
        by === "name"
          ? names.compare(a.c.name, b.c.name)
          : by === "updated"
            ? b.c.updatedAt.localeCompare(a.c.updatedAt)
            : (b[by] ?? -Infinity) - (a[by] ?? -Infinity);
      return order || a.c.id.localeCompare(b.c.id);
    })
    .map((r) => r.c);
}

export type Grain = "day" | "week" | "month";
export type Bucket = Measures & {
  since: string;
  until: string;
  observedDays: number;
  totalDays: number;
  partial: boolean;
};
export function bucketSeries(points: Point[], grain: Grain): Bucket[] {
  const groups = new Map<string, Point[]>();
  for (const point of points) {
    const { date } = point;
    const key =
      grain === "week"
        ? addDays(date, -((new Date(date).getUTCDay() + 6) % 7))
        : grain === "month"
          ? date.slice(0, 7)
          : date;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(point);
  }
  return [...groups.values()].map(foldDays);
}
export function foldDays(rows: Point[]): Bucket {
  const sum = (key: keyof Measures) => preciseSum(rows.map((p) => p[key]));
  const leads = sum("leads"),
    leadSpend = sum("leadSpend"),
    conversions = sum("conversions"),
    googleSpend = sum("googleSpend");
  const actual = rows.filter((p) => p.observed);
  return {
    since: rows[0].date,
    until: rows[rows.length - 1].date,
    observedDays: actual.length,
    totalDays: rows.length,
    partial: actual.length !== rows.length || actual.some((p) => p.partial),
    spend: sum("spend"),
    leads,
    leadSpend,
    cpl: quotient(leadSpend, leads),
    conversions,
    googleSpend,
    costPerConversion: quotient(googleSpend, conversions),
    clicks: sum("clicks"),
    impressions: sum("impressions"),
    conversations: sum("conversations"),
  };
}
