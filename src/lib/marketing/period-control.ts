import type { DateRange } from "@/services/marketing-insights";

const monthName = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" });
/** Calendar dates are formatted without conversion through the browser timezone. */
export function compactMarketingRange(range: DateRange, includeYear = true) {
  const [fromYear, fromMonth, fromDay] = range.since.split("-");
  const [toYear, toMonth, toDay] = range.until.split("-");
  const suffix = includeYear || fromYear !== toYear ? ` ${toYear}` : "";
  if (range.since === range.until) return `${fromDay} ${monthName(range.since)}${suffix}`;
  if (fromYear === toYear && fromMonth === toMonth)
    return `${fromDay}–${toDay} ${monthName(range.until)}${suffix}`;
  return `${fromDay} ${monthName(range.since)}${fromYear !== toYear ? ` ${fromYear}` : ""} – ${toDay} ${monthName(range.until)}${suffix}`;
}
export function validateMarketingPeriod(since: string, until: string) {
  const validDate = (value: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T12:00:00Z`)) &&
    new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
  if (!validDate(since) || !validDate(until)) return "Selecione a data inicial e a data final.";
  const days = (Date.parse(`${until}T12:00:00Z`) - Date.parse(`${since}T12:00:00Z`)) / 86400000 + 1;
  if (days < 1) return "A data final deve ser igual ou posterior à inicial.";
  if (days > 367) return "Selecione um intervalo de até 367 dias.";
  return null;
}

/** Day keys belong to the account calendar. Arithmetic is deliberately independent of DST. */
export const dayCount = (range: DateRange) =>
  1 + (Date.parse(range.until) - Date.parse(range.since)) / 86400000;
export const addDays = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
export function calendarDay(now = new Date(), timeZone = "America/Sao_Paulo") {
  const fields = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).formatToParts(now);
  return ["year", "month", "day"].map((key) => fields.find((f) => f.type === key)?.value).join("-");
}
export const comparisonLabels = {
  duration: "Período anterior de mesma duração",
  month: "Mesmos dias do mês anterior",
  off: "Sem comparação",
} as const;
export type Comparison = keyof typeof comparisonLabels;
function previousMonth(day: string) {
  const d = new Date(day + "T12:00:00Z");
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0)).getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - 1);
  d.setUTCDate(Math.min(+day.slice(8), lastDay));
  return d.toISOString().slice(0, 10);
}
export function comparisonFor(range: DateRange, mode: Comparison): DateRange {
  if (mode === "month")
    return { since: previousMonth(range.since), until: previousMonth(range.until) };
  // For "off" we keep the reference deterministic for old consumers. It isn't fetched or shown.
  return { since: addDays(range.since, -dayCount(range)), until: addDays(range.since, -1) };
}
export function periodPresets(today = calendarDay()) {
  const monday = addDays(today, -((new Date(today).getUTCDay() + 6) % 7));
  const month = today.slice(0, 8) + "01";
  const yesterday = addDays(today, -1);
  return [
    { label: "Hoje", since: today, until: today },
    { label: "Ontem", since: yesterday, until: yesterday },
    { label: "Esta semana", since: monday, until: today },
    { label: "Semana passada", since: addDays(monday, -7), until: addDays(monday, -1) },
    { label: "Últimos 7 dias", since: addDays(today, -6), until: today },
    { label: "Este mês", since: month, until: today },
    { label: "Mês anterior", since: previousMonth(month), until: addDays(month, -1) },
    { label: "Últimos 30 dias", since: addDays(today, -29), until: today },
  ];
}
/** No shared endpoints. Each source request remains inside the RPC's 367-day contract. */
export function periodBlocks(range: DateRange) {
  if (!Number.isInteger(dayCount(range)) || dayCount(range) < 1)
    throw new Error("Intervalo inválido.");
  const blocks: DateRange[] = [];
  for (let since = range.since; since <= range.until; ) {
    const boundary = addDays(since, 366);
    const until = boundary < range.until ? boundary : range.until;
    blocks.push({ since, until });
    if (until === range.until) break;
    since = addDays(until, 1);
  }
  return blocks;
}
