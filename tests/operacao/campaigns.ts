import type { MarketingCampaign } from "../../src/types/marketing";
const leads = [
  3, 1, 1, 0, 2, 1, 0, 0, 1, 2, 1, 3, 1, 2, 3, 0, 3, 3, 2, 1, 0, 1, 0, 0, 2, 3, 2, 7, 1, 12, 12, 1,
  6, 5, 2, 10, 9, 5, 3, 3, 8, 3,
];
const days = leads.map((_, i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10));
function split(total: number, weights: number[], position: number) {
  const sum = (n: number) => weights.slice(0, n).reduce((x, y) => x + y, 0);
  const to = (n: number) => Math.round((total * sum(n)) / sum(weights.length));
  return to(position + 1) - to(position);
}
// Separate comparison window for the 42-day audit. Zero leads on an observed day
// are different from a missing record. Preserve both cases across the two windows.
function previousPeriod(i: number, financial: boolean): MarketingCampaign["dailyMetrics"] {
  if (i !== 0) return [];
  const weights = Array.from({ length: 42 }, (_, day) => 4 + ((day * 17) % 11));
  return weights.map((_, j) => {
    const count = [6, 10, 13, 21, 26, 27, 31].includes(j) ? 1 : 0;
    return {
      date: new Date(Date.UTC(2026, 8, 20 + j)).toISOString().slice(0, 10),
      leads: count,
      clicks: 5 + (j % 7),
      accesses: 0,
      views: 0,
      impressions: 180 + j,
      conversions: count,
      spend: financial ? split(42955, weights, j) / 100 : undefined,
    };
  });
}
// Two distinct ad accounts. The second Meta campaign and all Google spend fall after page one.
export function auditCampaigns(base: MarketingCampaign[], financial: boolean) {
  return Array.from({ length: 48 }, (_, i): MarketingCampaign => {
    const google = i >= 42 && i < 46;
    const morar = i >= 46;
    const active = [0, 37, 44].includes(i);
    const label =
      i === 0
        ? "Apartamentos no Centro · Formulário"
        : i === 37
          ? "Casas com jardim · Captação"
          : i === 44
            ? "Pesquisa · Imóveis à venda"
            : i === 46
              ? "Visitas ao perfil · Apartamentos"
              : i === 47
                ? "WhatsApp · Casas na região central"
                : (google ? "Pesquisa" : "Residenciais") + " · " + String(i + 1).padStart(2, "0");
    return {
      ...base[google ? 2 : morar ? 1 : 0],
      id: "10000000-0000-4000-8000-" + String(i + 1).padStart(12, "0"),
      name: label,
      startDate: "2026-09-01",
      endDate: "2026-12-31",
      externalCampaignId: String(90001 + i),
      status: active ? "Ativa" : "Pausada",
      syncStatus: "synced",
      syncError: null,
      collectionCoverage: morar ? "unavailable" : "complete",
      providerState: { nativeStatus: active ? "ACTIVE" : "PAUSED" },
      objective:
        google || i === 46 ? "Visitas" : i === 47 ? "Relacionamento" : "Leads qualificados",
      externalAccountId: google ? "1234567890" : morar ? "123456788" : "123456789",
      dailyMetrics: !active
        ? []
        : [
            ...previousPeriod(i, financial),
            ...days.flatMap((date, j) => {
              if (j === 23 || (google && j >= 2 && j <= 17)) return [];
              const start = j < 30 ? 0 : j < 32 ? 30 : 32,
                end = j < 30 ? 30 : j < 32 ? 32 : 42;
              const weights = leads
                .slice(start, end)
                .map((n, k) =>
                  k + start === 23 || (google && k + start >= 2 && k + start <= 17) ? 0 : n + 3,
                );
              const amount = google
                ? [38341, 8701, 38604]
                : i === 0
                  ? [52653, 4890, 13699]
                  : [51610, 2968, 16566];
              const count = google
                ? 0
                : split(
                    (i === 0 ? [53, 15, 50] : [5, 2, 0])[start === 0 ? 0 : start === 30 ? 1 : 2],
                    weights,
                    j - start,
                  );
              const clicks = google
                ? split(start === 0 ? 736 : start === 30 ? 124 : 654, weights, j - start)
                : 10 + j;
              return [
                {
                  date,
                  leads: count,
                  clicks,
                  accesses: 0,
                  views: 0,
                  impressions: clicks * 24,
                  conversions: google
                    ? split(start === 0 ? 3600 : start === 30 ? 533 : 3918, weights, j - start) /
                      100
                    : count,
                  spend: financial
                    ? split(amount[start === 0 ? 0 : start === 30 ? 1 : 2], weights, j - start) /
                      100
                    : undefined,
                },
              ];
            }),
          ],
    };
  });
}
