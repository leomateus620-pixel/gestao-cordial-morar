import type { PublicProperty, SiteSearch } from "./contract";
import type { RecommendationIntent, RecommendationProfile } from "./recommendations";

type Signal = RecommendationIntent["signals"][number];
type Area = keyof PublicProperty["areas"];

/** Each brand has property_id PRIMARY KEY and public_id UNIQUE in *_site_publications.
 * Slugs, codes, photos and individual impressions are not independent identities. */
export function distinctSignals(signals: Signal[]) {
  const byId = new Map<string, Signal>();
  const strength = { view: 1, detail: 2, favorite: 3 };
  for (const signal of signals) {
    const previous = byId.get(signal.id);
    if (!previous || strength[signal.kind] > strength[previous.kind]) byId.set(signal.id, signal);
  }
  return [...byId.values()];
}

function inRange(n: number | null, min?: number, max?: number) {
  return (min == null || (n != null && n >= min)) && (max == null || (n != null && n <= max));
}

/** Mirror *_site_filtered for the fresh public documents read after ranking and on reopen. */
export function matchesCriteria(p: PublicProperty, f: Partial<SiteSearch>) {
  if (f.q || f.referencia) return false;
  if (f.finalidade && f.finalidade !== p.operation) return false;
  if (f.tipo && f.tipo !== p.type) return false;
  if (f.cidade && f.cidade !== p.city) return false;
  if (f.bairro && f.bairro !== p.district) return false;
  if (f.estagio && f.estagio !== p.stage) return false;
  if (f.valorModo && f.valorModo !== p.priceMode) return false;
  if ((f.precoMin != null || f.precoMax != null) && p.priceMode !== "fixo") return false;
  if (!inRange(p.price, f.precoMin, f.precoMax)) return false;
  if (!inRange(p.areas[f.areaTipo ?? "construida"], f.areaMin, f.areaMax)) return false;
  for (const [value, criterion] of [
    [p.bedrooms, f.dormitorios],
    [p.bathrooms, f.banheiros],
    [p.suites, f.suites],
    [p.parking, f.vagas],
  ] as const) {
    if (
      criterion != null &&
      (value == null || (f.contagem === "exata" ? value !== criterion : value < criterion))
    )
      return false;
  }
  for (const [value, criterion] of [
    [p.furnished, f.mobiliado],
    [p.exchange, f.permuta],
    [p.financing, f.financiamento],
    [p.featured, f.destaque],
    [p.cover != null && p.photoCount > 0, f.fotos],
  ] as const) {
    if (criterion != null && value !== (criterion === "sim")) return false;
  }
  return true;
}

export type ResolvedIntent = {
  profile: RecommendationProfile;
  evidence: Signal[];
  bedrooms?: number;
  area?: { kind: Area; min: number; max: number };
};

function agreement<T>(values: Array<T | null>) {
  const first = values[0];
  return first != null && values.every((value) => value === first) ? first : undefined;
}

/** No averages across incompatible budgets. Allow just 5% around the observed interval. */
function coherentRange(values: number[], ratio: number) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  if (values.length < 2 || low <= 0 || high > low * ratio) return;
  return { min: Math.floor(low * 0.95 * 100) / 100, max: Math.ceil(high * 1.05 * 100) / 100 };
}

export function resolveIntent(
  intent: RecommendationIntent,
  publicSignals: PublicProperty[],
  priceRatio: number,
): ResolvedIntent | undefined {
  const f = intent.filters;
  if (f.q || f.referencia || f.fotos === "nao") return;
  const byId = new Map(publicSignals.map((p) => [p.id, p]));
  const observed = distinctSignals(intent.signals).flatMap((signal) => {
    const property = byId.get(signal.id);
    return property && matchesCriteria(property, f) ? [{ signal, property }] : [];
  });
  // A single opening/favorite isn't a budget. Views alone require three distinct listings.
  const strong =
    observed.length >= 3 ||
    (observed.length >= 2 && observed.some((o) => o.signal.kind !== "view"));
  const rows = strong ? observed.map((o) => o.property) : [];
  const finalidade = f.finalidade ?? agreement(rows.map((p) => p.operation));
  const tipo = f.tipo || agreement(rows.map((p) => p.type));
  if (!finalidade || !tipo) return;

  const prices = observed.flatMap(({ property: p }) =>
    p.priceMode === "fixo" && p.price != null && p.price > 0 ? [p.price] : [],
  );
  const range = coherentRange(prices, priceRatio);
  if (f.precoMax == null && prices.length >= 2 && !range) return;
  const infer = strong && f.precoMax == null && range != null;
  if ((!f.finalidade || !f.tipo) && f.precoMax == null && !infer && f.valorModo !== "consulte")
    return;

  const cidade = f.cidade || agreement(rows.map((p) => p.city));
  const bairro = f.bairro || (cidade ? agreement(rows.map((p) => p.district)) : undefined);
  const filters: Partial<SiteSearch> = {
    ...f,
    finalidade,
    tipo,
    cidade,
    bairro,
    fotos: "sim",
    valorModo: f.valorModo ?? "fixo",
    pagina: 1,
    ...(infer ? { precoMin: Math.max(f.precoMin ?? 0, range.min), precoMax: range.max } : {}),
  };
  const result: ResolvedIntent = {
    profile: { filters, inferredBudget: infer },
    evidence: observed.map((o) => o.signal),
    bedrooms: f.dormitorios ?? agreement(rows.map((p) => p.bedrooms)),
  };
  // Only compare areas measured on the same basis. Inferred attributes affect order only.
  if (f.areaMin == null && f.areaMax == null) {
    for (const kind of ["util", "construida", "terreno", "total"] as const) {
      const area = coherentRange(
        rows.map((p) => p.areas[kind] ?? 0),
        1.2,
      );
      if (area) {
        result.area = { kind, ...area };
        break;
      }
    }
  }
  return result;
}

export function eligible(
  documents: PublicProperty[],
  { filters }: RecommendationProfile,
  currentId?: string,
) {
  const seen = new Set<string>();
  return documents.filter((p) => {
    if (seen.has(p.id) || p.id === currentId || !p.cover || p.photoCount < 1) return false;
    if (p.priceMode === "consulte" ? filters.valorModo !== "consulte" : !p.price) return false;
    if (!matchesCriteria(p, filters)) return false;
    seen.add(p.id);
    return true;
  });
}

export const reasons = ["type", "district", "budget", "bedrooms", "area"] as const;
type Reason = (typeof reasons)[number];

/** The fallback and the model share one eligible shortlist. No descriptions, contact or URLs. */
export function rankCandidates(items: PublicProperty[], resolved: ResolvedIntent) {
  const {
    profile: { filters: f },
    bedrooms,
    area,
    evidence,
  } = resolved;
  const viewed = new Set(evidence.map((s) => s.id));
  return items
    .map((p) => {
      const facts: Reason[] = ["type"];
      if (f.bairro && f.bairro === p.district) facts.push("district");
      if (f.precoMax != null || f.precoMin != null) facts.push("budget");
      if (bedrooms != null && bedrooms === p.bedrooms) facts.push("bedrooms");
      if (
        area
          ? inRange(p.areas[area.kind], area.min, area.max)
          : f.areaMin != null || f.areaMax != null
      )
        facts.push("area");
      const novel = !viewed.has(p.id);
      return { id: p.id, facts, novel, bedrooms: p.bedrooms, parking: p.parking, price: p.price };
    })
    .sort((a, b) => Number(b.novel) - Number(a.novel) || b.facts.length - a.facts.length)
    .slice(0, 6);
}
