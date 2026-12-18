import { z } from "zod";
import type { SiteBrand } from "./brand";
import { siteChannel } from "./channel.server";
import {
  recommendationFiltersSchema,
  recommendationProfileSchema,
  type RecommendationProfile,
  type RecommendationResult,
} from "./recommendations";
import {
  recommendationRelease,
  recommendationsDisabled,
  recommendationPriceRatio,
} from "./recommendations-config.server";
import {
  distinctSignals,
  eligible,
  rankCandidates,
  resolveIntent,
  type ResolvedIntent,
} from "./recommendations-engine";
import { modelOrder, recommendationKey } from "./recommendations-model.server";
import { whatsappNumber } from "./experience";
import { areaLabels, areaLabel } from "./card-format";
import {
  recommendationContact,
  recommendationCandidates,
  siteDb,
  SiteUnavailable,
  summaries,
} from "./service.server";

const id = z.string().uuid().toLowerCase();
const requestSchema = z
  .strictObject({
    mode: z.enum(["auto", "manual"]),
    intent: z.strictObject({
      version: id,
      filters: recommendationFiltersSchema,
      signals: z
        .array(
          z.strictObject({
            id,
            kind: z.enum(["detail", "favorite", "view"]),
          }),
        )
        .max(12),
    }),
    // Accepted from pages opened before the opt-in was removed; no longer consulted.
    personalized: z.boolean().optional(),
    pilotSlot: z.int().min(0).max(99).optional(),
    currentId: id.optional(),
    savedIds: z.array(id).max(3).optional(),
    profile: recommendationProfileSchema.optional(),
  })
  .refine((body) =>
    body.savedIds == null ? body.profile == null : body.mode === "manual" && body.profile != null,
  );

// Atomic ON CONFLICT in the existing per-brand RPC. These are aggregate resource budgets
// and a digest of an ephemeral operation UUID, never IP, browser or audience identifiers.
async function take(
  brand: SiteBrand,
  signal: AbortSignal,
  bucket: string,
  limit: number,
  seconds: number,
) {
  const input = new TextEncoder().encode(`${brand}:recommendations:${bucket}`);
  const hash = await crypto.subtle.digest("SHA-256", input);
  const { data, error } = await siteDb(signal).rpc(`${siteChannel(brand).namespace}_take_rate`, {
    _bucket: Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, "0")).join(""),
    _limit: limit,
    _seconds: seconds,
  });
  if (error) throw new SiteUnavailable();
  return data === true;
}

async function order(
  brand: SiteBrand,
  signal: AbortSignal,
  version: string,
  candidates: ReturnType<typeof rankCandidates>,
  resolved: ResolvedIntent,
  useModel: boolean,
) {
  const ids = candidates.map((p) => p.id);
  const near = candidates.filter((c) => c.score >= candidates[0].score - 3);
  if (near.length < 2 || !useModel) return { ids, health: "deterministic" as const };
  const fallback = (reason: string) => {
    console.info("site_recommendations_fallback", { brand, reason });
    return { ids, health: "fallback" as const };
  };
  const key = recommendationKey();
  if (!key) return fallback("no_key");
  try {
    // Bound the number of stored version hashes as well as paid requests. A duplicate
    // can consume an attempt but never buys a retry after an error or a closed tab.
    if (!(await take(brand, signal, "ai", 120, 86400))) return fallback("budget");
    if (!(await take(brand, signal, version, 1, 30 * 86400))) return fallback("duplicate");
    const ordered = await modelOrder(key, near, resolved, signal);
    return { ids: [...ordered, ...ids.slice(near.length)], health: "model" as const };
  } catch {
    signal.throwIfAborted();
    return fallback("unavailable_or_invalid");
  }
}

export async function recommend(
  input: unknown,
  brand: SiteBrand,
  signal: AbortSignal,
  origin?: string,
): Promise<RecommendationResult | null> {
  const { mode, intent, savedIds, profile, currentId, pilotSlot } = requestSchema.parse(input);
  const release = recommendationRelease(brand, origin);
  const autoEnabled = release.percent > 0;
  const empty = { items: [], autoEnabled };
  if (
    recommendationsDisabled(brand) ||
    (mode === "auto" && (!autoEnabled || pilotSlot == null))
  )
    return empty;
  if (!(await take(brand, signal, "read", 180, 60))) return null;

  const recheck = async (
    ids: string[],
    criteria: RecommendationProfile,
    health: RecommendationResult["health"],
    resolved?: ResolvedIntent,
  ) => {
    const [documents, whatsapp] = await Promise.all([
      summaries(ids, brand, signal),
      recommendationContact(brand, signal),
    ]);
    const items = eligible(documents.items, criteria, currentId)
      .filter(
        (p) =>
          ids.includes(p.id) &&
          whatsapp !== null &&
          (whatsappNumber(p.responsible?.whatsapp) || whatsappNumber(whatsapp)),
      )
      .slice(0, 3)
      .map((p) => ({ ...p, address: null, features: [] }));
    const reasons: Record<string, string> = {};
    const used = new Set<string>();
    for (const p of items) {
      const f = criteria.filters;
      const pref = resolved?.preferences;
      const near = pref?.area;
      const measure = near && p.areas[near.kind];
      const district =
        p.district &&
        (f.bairro === p.district ||
          (pref?.district?.value === p.district && (f.cidade ?? pref?.city?.value) === p.city));
      const other = items.filter((item) => item.id !== p.id);
      const fixed = p.priceMode === "fixo" ? p.price : null;
      const options = [
        district &&
          p.parking &&
          p.parking === (pref?.parking?.value ?? f.vagas) &&
          `${p.parking} vaga${p.parking === 1 ? "" : "s"} em ${p.district}`,
        near &&
          measure &&
          Math.abs(measure / near.value - 1) <= 0.15 &&
          `${areaLabels[near.kind]} de ${areaLabel(measure, p.areaUnits?.[near.kind])}`,
        fixed &&
          other.length &&
          other.every((q) => q.price != null && q.price > fixed) &&
          "Menor preço desta seleção",
        fixed &&
          f.precoMin != null &&
          f.precoMax != null &&
          f.precoMax > f.precoMin &&
          Math.abs(fixed - (f.precoMin + f.precoMax) / 2) <= (f.precoMax - f.precoMin) * 0.05 &&
          (criteria.inferredBudget
            ? "Valor próximo aos imóveis vistos"
            : "No meio da faixa de preço escolhida"),
        p.parking &&
          other.length &&
          other.every((q) => q.parking != null && q.parking < p.parking!) &&
          `${p.parking} vaga${p.parking === 1 ? "" : "s"}, mais que as outras opções`,
        p.furnished && "Já mobiliado",
        p.financing && "Aceita financiamento",
        p.parking && `${p.parking} vaga${p.parking === 1 ? "" : "s"} de garagem`,
        p.bedrooms &&
          p.district &&
          `${p.bedrooms} quarto${p.bedrooms === 1 ? "" : "s"} em ${p.district}`,
        fixed &&
          f.precoMax &&
          fixed < f.precoMax &&
          `${(f.precoMax - fixed).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} abaixo do ${criteria.inferredBudget ? "limite estimado" : "teto escolhido"}`,
        fixed && fixed === f.precoMax && !criteria.inferredBudget && "No teto de preço escolhido",
        p.district && `${p.type} em ${p.district}`,
      ];
      const reason = options.find((v): v is string => typeof v === "string" && !used.has(v));
      if (reason) {
        used.add(reason);
        reasons[p.id] = reason;
      }
    }
    return {
      items,
      profile: criteria,
      autoEnabled,
      whatsapp: whatsapp ?? "",
      exposure: mode === "auto" ? release.percent : undefined,
      reasons,
      health: items.length ? health : ("inventory" as const),
    };
  };
  if (savedIds && profile) return recheck(savedIds, profile, "saved");

  const signals = distinctSignals(intent.signals);
  const source = await summaries(
    signals.map((s) => s.id),
    brand,
    signal,
  );
  const resolved = resolveIntent(
    { ...intent, signals },
    source.items,
    recommendationPriceRatio(brand),
  );
  if (!resolved) return { ...empty, health: "insufficient" };
  const excluded = signals.filter((s) => s.kind !== "view").map((s) => s.id);
  if (currentId) excluded.push(currentId);
  const result = await recommendationCandidates(brand, signal, resolved, excluded);
  const candidates = rankCandidates(
    eligible(result.items, resolved.profile, currentId).filter((p) => !excluded.includes(p.id)),
    resolved,
    result.scores,
  );
  if (!candidates.length) return { ...empty, health: "inventory" };
  const { ids, health } = await order(
    brand,
    signal,
    intent.version,
    candidates,
    resolved,
    mode === "auto" &&
      release.ai &&
      pilotSlot != null &&
      pilotSlot < release.percent,
  );
  signal.throwIfAborted();
  return recheck(ids, resolved.profile, health, resolved);
}
