import { z } from "zod";
import { campaignStats, periodKpis } from "@/services/marketing-insights";
import { aggregateWindow, quotient } from "./analytics";
import type { MarketingCampaign } from "@/types/marketing";
import { marketingCampaignDto, type CampaignRow } from "./marketing.dto";

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => {
    const parsed = new Date(`${d}T12:00:00Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === d;
  }, "Data inválida.");
export const reportScopeSchema = z.object({
  omitSpend: z.boolean().optional(),
  imobiliaria: z.enum(["cordial", "morar"]),
  type: z.enum(["executive", "detailed", "funnel"]),
  filters: z
    .object({
      since: date,
      until: date,
      accountId: z
        .string()
        .regex(/^(act_)?\d{1,80}$/)
        .nullish(),
      platform: z.enum(["meta", "google", "manual"]).nullish(),
      status: z.string().max(40).nullish(),
      search: z.string().max(100).optional(),
    })
    .refine(
      (v) => v.until >= v.since && Date.parse(v.until) - Date.parse(v.since) <= 366 * 86400000,
      "Selecione até 367 dias, em ordem cronológica.",
    ),
});
export type MarketingReportScope = z.input<typeof reportScopeSchema>;
export type ReportSource = {
  items: CampaignRow[];
  total: number;
  financial_visible: boolean;
  captured_at: string;
  funnel: { submissions: number; attendances: number; linkedSubmissions: number };
};
/** Pure, shared dashboard/PDF math. No contacts, notes, owners or raw Graph responses. */
export function buildMarketingReport(
  scope: MarketingReportScope,
  source: ReportSource,
  reconciled?: MarketingCampaign[],
) {
  // The private snapshot provides CRM counts and the authorized campaign set.
  // A Google row is only usable after checking its account coverage against the Google RPC.
  if (source.items.length !== source.total) {
    throw new Error("O relatório está incompleto. Reduza o escopo e tente novamente.");
  }
  const includesGoogle =
    scope.filters.platform === "google" || source.items.some((row) => row.platform === "google");
  if (includesGoogle && !reconciled)
    throw new Error("É preciso conciliar a coleta do Google Ads antes de gerar o relatório.");
  const campaigns =
    reconciled ?? source.items.map((c) => marketingCampaignDto(c, source.financial_visible));
  if (
    campaigns.length !== source.total ||
    campaigns.some(
      (c, i) =>
        c.id !== source.items[i].id ||
        c.imobiliaria !== scope.imobiliaria ||
        (c.platform === "google" && c.collectionCoverage === "error"),
    )
  )
    throw new Error("O relatório está incompleto. Confira as conexões e tente novamente.");
  const range = { since: scope.filters.since, until: scope.filters.until };
  const analysis = aggregateWindow(campaigns, range, source.financial_visible);
  const { totals, leadSource } = analysis;
  const googleOnly = includesGoogle && !leadSource;
  const stats = campaigns.map((c) => campaignStats(c, range.since.slice(0, 7), range));
  const rows = stats.map((s) => {
    const rollup = aggregateWindow([s.campaign], range, source.financial_visible).totals;
    const google = s.campaign.platform === "google";
    return {
      id: s.campaign.id,
      name: s.campaign.name,
      platform: s.campaign.platform ?? "manual",
      status: s.campaign.status,
      currency: s.currency,
      timezone: s.campaign.accountTimezone,
      accountId: s.campaign.externalAccountId ?? null,
      spend: rollup.spend,
      ...(google
        ? { conversions: rollup.conversions, costPerConversion: rollup.costPerConversion }
        : {}),
      leads: google ? null : rollup.leads,
      clicks: s.hasData ? s.clicks : null,
      impressions: s.hasData ? s.impressions : null,
      ctr: s.hasData ? s.ctr : null,
      cpl: rollup.cpl,
      reach: s.reach,
      frequency: s.frequency,
      updatedAt: s.campaign.lastSyncedAt,
      coverage:
        s.campaign.collectionCoverage === "complete" && !s.campaign.dailyMetrics.length
          ? "empty"
          : s.campaign.collectionCoverage === "partial"
            ? "partial"
            : s.campaign.syncStatus === "error"
              ? "error"
              : s.campaign.syncStatus === "partial"
                ? "partial"
                : s.campaign.dailyMetrics.some(
                      (d) => d.date >= range.since && d.date <= range.until,
                    )
                  ? "data"
                  : s.campaign.periodAggregate?.since === range.since &&
                      s.campaign.periodAggregate.until === range.until
                    ? s.campaign.periodAggregate.has_data === false &&
                      !s.campaign.periodAggregate.reach
                      ? "empty"
                      : "partial"
                    : "pending",
    };
  });
  const coverage = Object.fromEntries(
    ["data", "empty", "pending", "partial", "error"].map((key) => [
      key,
      rows.filter((r) => r.coverage === key).length,
    ]),
  );
  return {
    version: 1 as const,
    scope,
    capturedAt: source.captured_at,
    financialVisible: source.financial_visible,
    total: source.total,
    rows,
    rollup: {
      googleOnly,
      leadSource,
      leadCurrency: totals.leadCurrency,
      conversions: totals.conversions,
      costPerConversion: totals.costPerConversion,
      state: totals.state,
    },
    kpis: {
      ...periodKpis(stats),
      spend: totals.spend,
      cpl: totals.cpl,
      leads: totals.leads,
      clicks: totals.clicks,
      impressions: totals.impressions,
      currency: totals.currency,
      mixedCurrencies: totals.state === "mixed",
      cpc: quotient(totals.spend, totals.clicks),
      cpm: quotient(totals.spend == null ? null : 1000 * totals.spend, totals.impressions),
    },
    trend: analysis.daily.map((d) => ({
      date: d.date,
      label: d.date.slice(8) + "/" + d.date.slice(5, 7),
      leads: d.leads,
      conversions: d.conversions,
      clicks: d.clicks,
      spend: d.spend,
      cpl: d.cpl,
      ctr: quotient(d.clicks == null ? null : 100 * d.clicks, d.impressions),
    })),
    funnel: source.funnel,
    coverage,
    timezones: [...new Set(rows.map((r) => r.timezone).filter(Boolean))] as string[],
    definitions: [
      "Todos os cliques reportados entram no total. Cliques no link representam uma parte desse volume.",
      includesGoogle
        ? "O Google atribui conversões fracionadas. O custo por conversão usa apenas o investimento do Google."
        : "Os leads Meta usam uma família de ações por linha, sem duplicar eventos equivalentes.",
      leadSource === "meta"
        ? "O CPL usa apenas gasto e leads reportados pela Meta. O CRM contabiliza separadamente os contatos importados."
        : "Os leads manuais ficam separados das conversões Google e das submissões do CRM.",
      "Alcance e frequência exigem um agregado exato do período. A soma entre dias ou campanhas pode repetir pessoas.",
      "Os totais financeiros exigem moeda conhecida e fuso compatível. Uma coleta parcial permite identificar apenas um subtotal.",
      "Os dias em branco indicam ausência de observação. A data considera o fuso da conta.",
    ],
  };
}
export type MarketingReportSnapshot = ReturnType<typeof buildMarketingReport>;
