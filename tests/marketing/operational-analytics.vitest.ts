import { describe, it, expect } from "vitest";
import { aggregateWindow, bucketSeries } from "../../src/lib/marketing/analytics";
import {
  comparisonIssue,
  canCompare,
  datesForMetric,
  metricIssue,
} from "../../src/components/marketing/results-model";
import { googleCampaign } from "../../src/lib/marketing/google-analysis";
import type { GoogleMarketingCampaign } from "../../src/lib/marketing/google-overview.types";
import { readDashboard } from "../../src/lib/marketing/campaign-page";
import {
  periodBlocks,
  comparisonFor,
  periodPresets,
  dayCount,
  addDays,
} from "../../src/lib/marketing/period-control";
import {
  changeMarketingQuery,
  marketingQueryRanges,
  marketingSearchSchema,
} from "../../src/lib/marketing/query-state";
import { marketingCampaignDto, type CampaignRow } from "../../src/lib/marketing/marketing.dto";
import { fixtureDashboard, fixtureGoogle } from "../operacao/analytics-fixture";
import { auditCampaigns } from "../operacao/campaigns";
import type { MarketingCampaign } from "../../src/types/marketing";

const base = (["meta", "meta", "google"] as const).map(
  (platform, i): MarketingCampaign => ({
    id: "id" + i,
    name: "Nome",
    platform,
    imobiliaria: i === 1 ? "morar" : "cordial",
    channel: i === 2 ? "Google" : "Facebook",
    currency: "BRL",
    accountTimezone: "America/Sao_Paulo",
    startDate: "2026-10-01",
    endDate: "2026-12-31",
    investment: 9900,
    financialVisible: true,
    objective: "Visitas",
    status: "Pausada",
    dailyMetrics: [],
    conversionRate: 0,
    costPerLead: null,
    diagnosis: "",
    bestLocation: "",
    notes: "",
    responsiblePerson: "",
    createdAt: "",
    updatedAt: "",
    clicks: 0,
    views: 0,
    leads: 0,
    accesses: 0,
    impressions: 0,
    locationBreakdown: [],
  }),
);
const records = auditCampaigns(base, true);
const range = { since: "2026-12-01", until: "2026-12-12" };
const q = { ...range, imobiliaria: "cordial" as const, analysis: true };
describe("Discrepâncias observadas em 12 de dezembro", () => {
  it("soma os dois canais com escopo completo, sem misturar conversões e leads", async () => {
    const page = await fixtureDashboard(records, q, true),
      a = page.analytics!.current;
    expect(page.total).toBe(46);
    expect(page.items).toHaveLength(25);
    expect(a.totals).toMatchObject({
      campaigns: 46,
      state: "complete",
      active: 3,
      complete: 46,
      spend: 854.28,
      leadSpend: 381.23,
      leads: 67,
      googleSpend: 473.05,
      conversions: 44.51,
    });
    expect(a.totals.cpl).toBeCloseTo(5.69, 2);
    expect(a.totals.costPerConversion).toBeCloseTo(473.05 / 44.51, 8);
    expect(a.sources.find((c) => c.source === "google")).toMatchObject({
      clicks: 778,
      cpl: null,
      leads: null,
    });
    const [top] = page.items;
    expect(top.dailyMetrics.reduce((v, d) => v + d.spend!, 0)).toBeCloseTo(185.89, 2);
    expect(top.dailyMetrics.reduce((v, d) => v + d.leads, 0)).toBe(65);
    const google = await fixtureGoogle(records, { ...range, agency: "cordial" }, true);
    expect(google.analytics!.current.totals).toMatchObject({
      campaigns: 4,
      leads: null,
      spend: 473.05,
      conversions: 44.51,
      clicks: 778,
    });
  });
  it("totais, série e ordenação estável independem da página ou tamanho do lote", async () => {
    const first = await fixtureDashboard(records, q, true);
    for (const sort of ["name", "spend", "leads", "updated", "clicks"] as const) {
      for (const size of [4, 7, 25, 40]) {
        const one = await fixtureDashboard(records, { ...q, sort, page: 1, pageSize: size }, true);
        const two = await fixtureDashboard(records, { ...q, sort, page: 2, pageSize: size }, true);
        expect(two.analytics).toEqual(first.analytics);
        expect(one.analytics).toEqual(two.analytics);
        expect(new Set(one.items.concat(two.items).map((c) => c.id)).size).toBe(
          Math.min(size * 2, 46),
        );
        if (sort === "spend") expect(one.items[0].platform).toBe("google");
      }
    }
  });
  for (const [until, spend, leads, cpl, len] of [
    ["2026-12-02", 1121.21, 75, 14.95, 32],
    ["2026-12-12", 1423.86, 125, 11.39, 42],
  ] as const) {
    it("preserva o último dia " + until + " e a lacuna de 24/11", async () => {
      const { analytics } = await fixtureDashboard(
        records,
        { ...q, since: "2026-11-01", until, platform: "meta" },
        true,
      );
      const a = analytics!.current;
      expect(a.totals).toMatchObject({ spend, leads, campaigns: 42 });
      expect(a.totals.cpl).toBeCloseTo(cpl, 2);
      expect(a.daily).toHaveLength(len);
      expect(a.daily.at(-1)?.date).toBe(until);
      expect(a.missing).toEqual(["2026-11-24"]);
      expect(a.daily[23]).toMatchObject({ spend: null, leads: null, observed: false });
      expect(a.daily[0].leads).not.toBeNull();
      const months = bucketSeries(a.daily, "month");
      expect(months[0].partial).toBe(true);
      for (const b of [...months, ...bucketSeries(a.daily, "week")])
        if (b.leads) expect(b.cpl).toBeCloseTo(b.leadSpend! / b.leads, 8);
    });
  }
});
const full = {
  ...records[0],
  collectionRange: range,
  dailyMetrics: [
    { date: range.since, spend: 9.999999, leads: 3, views: 0, accesses: 0, clicks: 22 },
  ],
};
const second = { ...full, id: "2", externalAccountId: "5678" };
describe("Cobertura e autorização", () => {
  it("explica a lacuna em uma conta mesmo quando a outra tem observação", () => {
    const narrow = { ...range, until: "2026-12-02" };
    const one = { ...full, collectionRange: narrow };
    const two = {
      ...second,
      collectionRange: narrow,
      platform: "google" as const,
      dailyMetrics: [{ ...full.dailyMetrics[0], date: narrow.until, conversions: 4.51 }],
    };
    const data = aggregateWindow([one, two], narrow, true);
    expect(data.totals.spend).toBe(19.999998);
    expect(data.missing).toEqual([]);
    expect(data.daily.every((day) => day.partial)).toBe(true);
    expect(data.sources.find((s) => s.source === "meta")?.missingDates).toEqual([narrow.until]);
    expect(datesForMetric(data, "leads").map((p) => p.observed)).toEqual([true, false]);
    expect(comparisonIssue(data, null, "spend")).toBe("Série diária parcial");
    expect(comparisonIssue(data, null, "leads")).toBe("1 dia sem dados");
  });
  it("não compara origens, moedas ou fusos incompatíveis nem mascara lacunas da referência", () => {
    const days = Array.from({ length: 12 }, (_, i) => ({
      ...full.dailyMetrics[0],
      date: addDays(range.since, i),
    }));
    const all = { ...full, dailyMetrics: days };
    const current = aggregateWindow([all], range, true);
    const previous = aggregateWindow([full], range, true);
    expect(comparisonIssue(current, previous, "leads")).toBe("Anterior · 11 dias sem dados");
    expect(comparisonIssue(current, current, "cpl")).toBeNull();
    expect(
      canCompare(current, aggregateWindow([{ ...all, currency: "USD" }], range, true), "spend"),
    ).toBe(false);
    expect(
      canCompare(
        current,
        aggregateWindow([{ ...all, accountTimezone: "UTC" }], range, true),
        "leads",
      ),
    ).toBe(false);
    expect(
      canCompare(current, aggregateWindow([{ ...all, platform: undefined }], range, true), "leads"),
    ).toBe(false);
    expect(metricIssue(aggregateWindow([{ ...all, dailyMetrics: [] }], range, true), "cpl")).toBe(
      "Sem leads no período",
    );
  });
  it("não infere veiculação zero de uma conexão em erro ou de uma série suprimida", () => {
    const data = aggregateWindow(
      [
        {
          ...full,
          dailyMetrics: [],
          syncStatus: "error",
          collectionCoverage: "error",
          periodAggregate: { ...range, has_data: false, reach: null, frequency: null },
        },
      ],
      range,
      true,
    );
    expect(data.totals).toMatchObject({ state: "connection", spend: null, leads: null });
    const masked = googleCampaign(
      {
        id: "g",
        dailySeries: null,
        metrics: {},
        coverage: "complete",
        currency: null,
      } as GoogleMarketingCampaign,
      range,
      true,
    );
    expect(aggregateWindow([masked], range, true).totals).toMatchObject({
      spend: null,
      conversions: null,
      complete: 0,
    });
  });
  it("não cobra orçamento, não inventa BRL e preserva zero confirmado", () => {
    expect(aggregateWindow([{ ...full, currency: null }], range, true).totals).toMatchObject({
      currency: null,
      spend: null,
      cpl: null,
      state: "unknown_currency",
    });
    expect(
      aggregateWindow([full, { ...second, currency: "USD" }], range, true).totals,
    ).toMatchObject({ spend: null, state: "mixed" });
    expect(
      aggregateWindow([full, { ...second, currency: null, dailyMetrics: [] }], range, true).totals,
    ).toMatchObject({ spend: 9.999999, state: "complete" });
    expect(
      aggregateWindow([full, { ...second, accountTimezone: "UTC" }], range, true).totals.state,
    ).toBe("timezone");
    expect(aggregateWindow([{ ...full, dailyMetrics: [] }], range, true).totals).toMatchObject({
      spend: 0,
      leads: 0,
      cpl: null,
      state: "empty",
    });
    expect(
      aggregateWindow([{ ...full, collectionCoverage: "error", dailyMetrics: [] }], range, true)
        .totals,
    ).toMatchObject({ spend: null, leads: null, cpl: null, state: "connection" });
    const zero = aggregateWindow(
      [{ ...full, dailyMetrics: [{ ...full.dailyMetrics[0], leads: 0, spend: 0 }] }],
      range,
      true,
    ).totals;
    expect(zero).toMatchObject({ leads: 0, spend: 0, cpl: null });
  });
  it("mantém o valor observado como subtotal e identifica a conta pendente", () => {
    const result = aggregateWindow(
      [full, { ...second, collectionCoverage: "partial", dailyMetrics: [] }],
      range,
      true,
    );
    expect(result.totals).toMatchObject({
      leadPartial: true,
      state: "partial",
      cpl: null,
      spend: 9.999999,
    });
    expect(result.sources).toHaveLength(2);
    expect(result.sources[1]).toMatchObject({ account: "5678", state: "unavailable" });
  });
  it("falha fechada na falta de permissão independente da ordem de entrada", async () => {
    const value = await fixtureDashboard([full, second], { ...q, sort: "spend" }, false);
    expect(value.analytics!.current.totals).toMatchObject({
      state: "restricted",
      spend: null,
      cpl: null,
    });
    expect(JSON.stringify(value)).not.toMatch(/9\.999999|9900/);
    expect(value.items[0].dailyMetrics[0]).not.toHaveProperty("spend");
  });
  it("aceita apenas linhas sincronizadas dos conectores e não usa investimento quando spend falta", () => {
    const dto = marketingCampaignDto(
      {
        platform: "google",
        daily_metrics: [
          { data: "2026-12-01", metric_source: "synced", spend: null, investimento: 200 },
          { data: "2026-12-02", metric_source: "manual", spend: 200, investimento: 200 },
        ],
      } as CampaignRow,
      true,
    );
    expect(dto.dailyMetrics).toHaveLength(1);
    expect(dto.dailyMetrics[0].spend).toBeUndefined();
  });
  it("paginação incompleta e observações duplicadas não produzem KPIs", async () => {
    await expect(
      readDashboard(
        q,
        async () => ({ financialVisible: true, total: 2, page: 1, pageSize: 1, items: [full] }),
        async () => [],
      ),
    ).rejects.toThrow(/todas/);
    expect(() =>
      aggregateWindow(
        [{ ...full, dailyMetrics: [...full.dailyMetrics, ...full.dailyMetrics] }],
        range,
        true,
      ),
    ).toThrow(/observação/);
  });
  it("mais de 367 dias sem sobreposição, primeiro dia disponível e validação de cada bloco", async () => {
    const oldest = "2025-04-28";
    const blocks = periodBlocks({ since: oldest, until: range.until });
    expect(blocks.every((r) => dayCount(r) <= 367)).toBe(true);
    expect(addDays(blocks[0].until, 1)).toBe(blocks[1].since);
    const previous = { ...full.dailyMetrics[0], date: oldest };
    const history = await fixtureDashboard(
      [{ ...full, startDate: "2021-12-17", dailyMetrics: [previous, ...full.dailyMetrics] }],
      { ...q, history: "all" },
      true,
      range.until,
    );
    expect(history.analytics?.current.range.since).toBe(oldest);
    expect(history.analytics?.current.totals.spend).toBe(19.999998);
    await expect(fixtureDashboard([full], { ...q, since: oldest }, true)).rejects.toThrow(/367/);
  });
  it("a mesma regra vale por calendário e competência, incluindo fevereiro bissexto", () => {
    const parsed = marketingSearchSchema.parse({
      agency: "cordial",
      accountId: "123",
      competence: "2026-12",
      comparison: "month",
    });
    const now = new Date("2026-12-12T23:30:00Z");
    expect(marketingQueryRanges(parsed, now)).toEqual(
      marketingQueryRanges(changeMarketingQuery(parsed, range), now),
    );
    expect(changeMarketingQuery(parsed, { agency: "morar" }).accountId).toBe("");
    expect(comparisonFor(range, "duration")).toEqual({ since: "2026-11-19", until: "2026-11-30" });
    expect(comparisonFor(range, "month")).toEqual({ since: "2026-11-01", until: "2026-11-12" });
    expect(comparisonFor({ since: "2028-03-01", until: "2028-03-31" }, "month").until).toBe(
      "2028-02-29",
    );
    expect(periodPresets("2026-12-12")[3]).toMatchObject({
      since: "2026-11-30",
      until: "2026-12-06",
    });
  });
});
