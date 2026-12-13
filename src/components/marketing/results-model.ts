import {
  bucketSeries,
  foldDays,
  quotient,
  type Bucket,
  type Grain,
  type Measures,
  type SpendState,
  type WindowTotals,
} from "@/lib/marketing/analytics";
import { compactMarketingRange } from "@/lib/marketing/period-control";
export const labels = {
  spend: "Investimento",
  leads: "Leads reportados",
  cpl: "CPL",
  clicks: "Cliques",
  impressions: "Impressões",
  conversations: "Conversas iniciadas",
  conversions: "Conversões Google",
  costPerConversion: "Custo por conversão",
  ctr: "CTR",
  cpc: "CPC",
};
export type Key = keyof typeof labels;
export const monetary = (key: Key) => ["spend", "cpl", "costPerConversion", "cpc"].includes(key);
export const ratioMetric = (key: Key) => ["cpl", "costPerConversion", "ctr", "cpc"].includes(key);
export const provider = { meta: "Meta Ads", google: "Google Ads", manual: "Manual" };
export const reason: Record<SpendState, string> = {
  unavailable: "Sem dados de gasto",
  restricted: "Acesso financeiro restrito",
  empty: "Sem veiculação confirmada",
  partial: "Subtotal · cobertura parcial",
  mixed: "Moedas diferentes",
  unknown_currency: "Moeda não informada",
  timezone: "Fusos sem conciliação",
  connection: "Conexão indisponível",
  complete: "Coleta completa",
};
export function unitFor(data: WindowTotals, key: Key) {
  if (key === "costPerConversion") {
    const currencies = new Set(
      data.sources
        .filter((source) => source.source === "google" && source.observed)
        .map((s) => s.currency),
    );
    return currencies.size === 1 ? [...currencies][0] : data.totals.currency;
  }
  return key === "cpl" ? data.totals.leadCurrency : data.totals.currency;
}
export function readMetric(row: Measures, key: Key) {
  if (key === "ctr") {
    const ratio = quotient(row.clicks, row.impressions);
    return ratio === null ? null : ratio * 100;
  }
  if (key === "cpc") return quotient(row.spend, row.clicks);
  return row[key];
}
const formatters = new Map<string, Intl.NumberFormat>();
export function formatValue(
  value: number | null,
  key: Key,
  currency?: string | null,
  compact = false,
) {
  if (value === null || !Number.isFinite(value)) return "—";
  const money = monetary(key);
  if (money && (!currency || !/^[A-Z]{3}$/.test(currency))) return "—";
  const cacheKey = String(money ? currency : "number") + compact;
  if (!formatters.has(cacheKey))
    formatters.set(
      cacheKey,
      new Intl.NumberFormat("pt-BR", {
        notation: compact ? "compact" : "standard",
        minimumFractionDigits: money && !compact ? 2 : 0,
        maximumFractionDigits: compact ? 1 : 2,
        ...(money ? { style: "currency", currency: currency! } : {}),
      }),
    );
  return formatters.get(cacheKey)!.format(value) + (key === "ctr" ? "%" : "");
}
export function percentChange(now: number | null, before: number | null) {
  if (now === null || before === null || before === 0) return null;
  const pct = (100 * (now - before)) / Math.abs(before);
  return (
    new Intl.NumberFormat("pt-BR", { signDisplay: "exceptZero", maximumFractionDigits: 1 }).format(
      pct,
    ) + "%"
  );
}
export function metricIssue(data: WindowTotals, key: Key) {
  const t = data.totals;
  if (monetary(key) && t.state === "restricted") return reason.restricted;
  if (key === "spend" && t.state === "empty") return "Sem veiculação no período";
  if (key === "cpl" && t.leads === 0 && !t.leadPartial) return "Sem leads no período";
  if ((key === "costPerConversion" || key === "conversions") && t.conversionPartial)
    return "Conversões parciais";
  if (key === "costPerConversion" && t.conversions === 0) return "Sem conversões no período";
  if (key === "cpl" && t.leadPartial) return "Cobertura de leads parcial";
  if (monetary(key) && readMetric(t, key) == null)
    return ["complete", "empty"].includes(t.state)
      ? "Sem base para o cálculo"
      : t.state === "partial"
        ? "Gasto incompleto"
        : reason[t.state];
  if (readMetric(t, key) == null) return "Sem observações";
  if (key === "spend" && t.state === "partial") return reason.partial;
  if (key === "leads" && t.leadPartial) return "Volume parcial";

  return null;
}
export function metricOptions(data: WindowTotals, financial: boolean, google: boolean) {
  const hasGoogle = google || data.sources.some((s) => s.source === "google");
  return (Object.keys(labels) as Key[]).filter((k) => {
    if (!financial && monetary(k)) return false;
    if (k === "leads" || k === "cpl") return !google && (!hasGoogle || data.leadSource !== null);
    if (k === "conversations") return data.totals.conversations !== null;
    if (k === "costPerConversion" || k === "conversions") return hasGoogle;
    return true;
  });
}
export function labelFor(key: Key, data: WindowTotals) {
  if (
    (key === "cpl" || key === "leads") &&
    data.leadSource &&
    data.sources.some((s) => s.source !== data.leadSource)
  )
    return labels[key] + (data.leadSource === "meta" ? " · Meta" : " · Manual");
  return labels[key];
}
export function canCompare(a: WindowTotals, b: WindowTotals | null, key: Key) {
  if (!b) return false;
  if (monetary(key) && (!unitFor(a, key) || unitFor(a, key) !== unitFor(b, key))) return false;
  if ((key === "cpl" || key === "leads") && a.leadSource !== b.leadSource) return false;
  const zones = (data: WindowTotals) =>
    [
      ...new Set(
        data.sources
          .filter(
            (row) =>
              row.observed &&
              (key === "leads" || key === "cpl"
                ? row.source === data.leadSource
                : key === "conversions" || key === "costPerConversion"
                  ? row.source === "google"
                  : true),
          )
          .map((row) => row.timezone),
      ),
    ]
      .sort()
      .join("|");
  const from = zones(a),
    to = zones(b);
  return !from || !to || from === to;
}
// A day with Google activity alone does not close a gap in Meta leads.
// Zero leads or clicks are observations, including when their ratios are undefined.
export function datesForMetric(data: WindowTotals, metric: Key) {
  return data.daily.map((p) => {
    const observed =
      metric === "cpl" || metric === "leads"
        ? p.leads != null
        : metric === "conversions" || metric === "costPerConversion"
          ? p.conversions != null
          : metric === "cpc"
            ? p.clicks != null && p.spend != null
            : metric === "ctr"
              ? p.clicks != null && p.impressions != null
              : readMetric(p, metric) != null;
    const partial =
      metric === "leads" || metric === "cpl"
        ? p.leadPartial || (metric === "cpl" && p.leads != null && p.leadSpend == null)
        : metric === "conversions" || metric === "costPerConversion"
          ? data.totals.conversionPartial ||
            (metric === "costPerConversion" && p.conversions != null && p.googleSpend == null)
          : p.partial;
    return { ...p, observed, partial };
  });
}
// The period total can be valid even when a daily row is missing. Preserve it and
// name the gap instead of claiming a percentage on an unobserved reference.
export function comparisonIssue(current: WindowTotals, previous: WindowTotals | null, key: Key) {
  const issue = metricIssue(current, key);
  if (issue) return issue;
  const dates = datesForMetric(current, key);
  const missing = dates.filter((p) => !p.observed).length;
  if (missing)
    return missing === current.daily.length
      ? "Sem série diária"
      : `${missing} ${missing === 1 ? "dia" : "dias"} sem dados`;
  if (dates.some((p) => p.partial)) return "Série diária parcial";
  if (!previous) return null;
  if (!canCompare(current, previous, key)) return "Referência incompatível";
  if (previous.totals.state === "empty" || !previous.totals.observed)
    return previous.totals.state === "empty" ? "Sem veiculação anterior" : "Sem base anterior";
  if (metricIssue(previous, key)) return "Base anterior insuficiente";
  const before = datesForMetric(previous, key);
  const prior = before.filter((p) => !p.observed).length;
  if (prior) return `Anterior · ${prior} ${prior === 1 ? "dia" : "dias"} sem dados`;
  return before.some((p) => p.partial) ? "Série anterior parcial" : null;
}
export function seriesFor(
  current: WindowTotals,
  previous: WindowTotals | null,
  grain: Grain,
  metric?: Key,
) {
  const items = bucketSeries(metric ? datesForMetric(current, metric) : current.daily, grain);
  const before = metric && previous ? datesForMetric(previous, metric) : previous?.daily;
  // Align by elapsed days. Calendar weeks can start on different weekdays across periods.
  let offset = 0;
  return items.map((item, i) => {
    const slice =
      before?.slice(
        offset,
        i === items.length - 1 && grain !== "day" ? undefined : offset + item.totalDays,
      ) ?? [];
    offset += item.totalDays;
    return { item, prior: slice.length ? foldDays(slice) : null };
  });
}
export const bucketLabel = (bucket: Bucket) => compactMarketingRange(bucket);
export const coverageLabel = (b: Bucket) =>
  !b.observedDays
    ? "Sem observação"
    : b.totalDays === 1
      ? b.partial
        ? "Coleta parcial"
        : "Com observação"
      : `${b.observedDays} de ${b.totalDays} dias${b.partial ? " · parcial" : ""}`;
