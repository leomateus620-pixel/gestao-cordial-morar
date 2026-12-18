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

type Weighted = { property: PublicProperty; signal: Signal; weight: number };
type Preference<T> = { value: T; weight: number };
export type ResolvedIntent = {
  profile: RecommendationProfile;
  evidence: Signal[];
  preferences: {
    version: number;
    district?: Preference<string>;
    city?: Preference<string>;
    parking?: Preference<number>;
    bedrooms?: Preference<number>;
    furnished?: Preference<boolean>;
    financing?: Preference<boolean>;
    price?: Preference<number>;
    area?: Preference<number> & { kind: Area };
  };
};

// Order is oldest to newest within the visit. A revisit can renew a vote, never multiply it.
const weights = { favorite: 8, detail: 4, view: 1 };
function preference<T>(rows: Weighted[], read: (p: PublicProperty) => T | null, points: number) {
  const totals = new Map<T, number>();
  let total = 0;
  for (const { property, weight } of rows) {
    const value = read(property);
    total += weight;
    if (value != null) totals.set(value, (totals.get(value) ?? 0) + weight);
  }
  for (const [value, votes] of totals) {
    if (votes > total / 2)
      return { value, weight: Math.round(((points * votes) / total) * Math.min(1, votes / 7)) };
  }
}

function agreement<T>(values: Array<T | null>) {
  const first = values[0];
  return first != null && values.every((value) => value === first) ? first : undefined;
}

function coherentRange(values: number[], ratio: number) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  if (values.length < 2 || low <= 0 || high > low * ratio) return;
  return { min: Math.floor(low * 0.95 * 100) / 100, max: Math.ceil(high * 1.05 * 100) / 100 };
}

function center(rows: Weighted[], read: (p: PublicProperty) => number) {
  return (
    rows.reduce((sum, r) => sum + r.weight * read(r.property), 0) /
    rows.reduce((sum, r) => sum + r.weight, 0)
  );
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
  const weighted = observed.map((row, i) => ({
    ...row,
    weight: weights[row.signal.kind] * 0.85 ** (observed.length - 1 - i),
  }));
  const strong = weighted.filter((r) => r.signal.kind !== "view");
  const inferFrom = strong.length >= 2 ? strong : [];
  const finalidade = f.finalidade ?? agreement(inferFrom.map((r) => r.property.operation));
  const tipo = f.tipo || agreement(inferFrom.map((r) => r.property.type));
  if (!finalidade || !tipo) return;
  const rows = weighted.filter(({ property: p }) => p.operation === finalidade && p.type === tipo);
  const priced = inferFrom.filter(
    ({ property: p }) => p.priceMode === "fixo" && (p.price ?? 0) > 0,
  );
  const range = coherentRange(
    priced.map((r) => r.property.price!),
    priceRatio,
  );
  const infer = f.precoMax == null && f.valorModo !== "consulte";
  if (infer && !range) return;
  if (f.valorModo === "consulte" && (f.precoMin != null || f.precoMax != null)) return;
  const filters: Partial<SiteSearch> = {
    ...f,
    finalidade,
    tipo,
    fotos: "sim",
    valorModo: f.valorModo ?? "fixo",
    pagina: 1,
    ...(infer && range
      ? { precoMin: Math.max(f.precoMin ?? 0, range.min), precoMax: range.max }
      : {}),
  };

  const city = preference(rows, (p) => p.city, 14);
  const preferences: ResolvedIntent["preferences"] = {
    version: 2,
    city: f.cidade ? undefined : city,
    district: f.bairro
      ? undefined
      : preference(rows, (p) => (p.city === (f.cidade ?? city?.value) ? p.district : null), 30),
    bedrooms: preference(rows, (p) => p.bedrooms, 14),
    parking: preference(rows, (p) => p.parking, 20),
    furnished: f.mobiliado ? undefined : preference(rows, (p) => p.furnished, 6),
    financing: f.financiamento ? undefined : preference(rows, (p) => p.financing, 6),
  };
  if (range) preferences.price = { value: center(priced, (p) => p.price!), weight: 20 };
  else if (f.precoMin != null && f.precoMax != null)
    preferences.price = { value: (f.precoMin + f.precoMax) / 2, weight: 10 };
  // areas are already m² in both site documents. areaUnits controls display only.
  const explicitArea = f.areaMin != null || f.areaMax != null;
  const kinds: Area[] = explicitArea
    ? [f.areaTipo ?? "construida"]
    : /terreno|rural|chácara|fazenda/i.test(tipo)
      ? ["terreno", "total"]
      : /casa/i.test(tipo)
        ? ["construida", "util", "total", "terreno"]
        : ["util", "construida", "total", "terreno"];
  for (const kind of kinds) {
    if (
      coherentRange(
        inferFrom.map((r) => r.property.areas[kind] ?? 0),
        1.2,
      )
    ) {
      preferences.area = { kind, value: center(inferFrom, (p) => p.areas[kind]!), weight: 14 };
      break;
    }
  }
  if (!preferences.area && f.areaMin != null && f.areaMax != null)
    preferences.area = { kind: kinds[0], value: (f.areaMin + f.areaMax) / 2, weight: 10 };
  return {
    profile: { filters, inferredBudget: infer },
    evidence: rows.map((r) => r.signal),
    preferences,
  };
}

export function eligible(
  documents: PublicProperty[],
  { filters }: RecommendationProfile,
  currentId?: string,
) {
  const seen = new Set<string>();
  return documents.filter((p) => {
    if (!p.reference.trim() || seen.has(p.id) || p.id === currentId || !p.cover || p.photoCount < 1)
      return false;
    if (p.priceMode === "consulte" ? filters.valorModo !== "consulte" : (p.price ?? 0) <= 0)
      return false;
    if (!matchesCriteria(p, filters)) return false;
    seen.add(p.id);
    return true;
  });
}

export const reasons = [
  "type",
  "district",
  "budget",
  "bedrooms",
  "parking",
  "area",
  "furnished",
  "financing",
] as const;
type Reason = (typeof reasons)[number];

function distance(value: number | null, target?: Preference<number>) {
  return value == null || !target?.value
    ? null
    : Math.round(100 * Math.abs(value / target.value - 1));
}

// SQL scores the complete eligible set before LIMIT. Only equal scores admit novelty
// and diversity tie breaks. The model can see at most six close finalists.
export function rankCandidates(
  items: PublicProperty[],
  resolved: ResolvedIntent,
  scores: Map<string, number>,
) {
  const {
    profile: { filters: f },
    preferences: pref,
    evidence,
  } = resolved;
  const viewed = new Set(evidence.map((s) => s.id));
  const pool = items.flatMap((p) => {
    const score = scores.get(p.id);
    if (score == null) return [];
    const facts: Reason[] = ["type"];
    if (
      p.district &&
      (f.bairro === p.district ||
        (pref.district?.value === p.district && (f.cidade ?? pref.city?.value) === p.city))
    )
      facts.push("district");
    if (f.precoMax != null) facts.push("budget");
    if ((pref.bedrooms?.value ?? f.dormitorios) === p.bedrooms && p.bedrooms)
      facts.push("bedrooms");
    if ((pref.parking?.value ?? f.vagas) === p.parking && p.parking) facts.push("parking");
    if (p.furnished && (pref.furnished?.value || f.mobiliado === "sim")) facts.push("furnished");
    if (p.financing && (pref.financing?.value || f.financiamento === "sim"))
      facts.push("financing");
    const areaDistance = pref.area ? distance(p.areas[pref.area.kind], pref.area) : null;
    if (areaDistance != null && areaDistance <= 15) facts.push("area");
    return [
      {
        id: p.id,
        score,
        facts,
        novel: !viewed.has(p.id),
        bedrooms: p.bedrooms,
        parking: p.parking,
        priceDistance: distance(p.price, pref.price),
        areaDistance,
        district: p.district,
        published: p.publishedAt,
      },
    ];
  });
  const ranked: typeof pool = [];
  const districts = new Set<string | null>();
  while (pool.length && ranked.length < 6) {
    pool.sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.novel) - Number(a.novel) ||
        Number(districts.has(a.district)) - Number(districts.has(b.district)) ||
        b.published.localeCompare(a.published) ||
        a.id.localeCompare(b.id),
    );
    const top = pool.shift()!;
    // Don't fill the strip with distant matches where stronger evidence exists.
    if (ranked.length && top.score < ranked[0].score - 22) break;
    ranked.push(top);
    districts.add(top.district);
  }
  return ranked;
}
