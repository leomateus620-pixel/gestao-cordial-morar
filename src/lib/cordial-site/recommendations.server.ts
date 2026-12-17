import { z } from "zod";
import type { SiteBrand } from "./brand";
import { siteChannel } from "./channel.server";
import {
  recommendationFiltersSchema,
  recommendationProfileSchema,
  type RecommendationProfile,
  type RecommendationResult,
} from "./recommendations";
import { recommendationPriceRatio, recommendationsEnabled } from "./recommendations-config.server";
import {
  distinctSignals,
  eligible,
  rankCandidates,
  resolveIntent,
  type ResolvedIntent,
} from "./recommendations-engine";
import { modelOrder, recommendationKey } from "./recommendations-model.server";
import { catalog, siteDb, SiteUnavailable, summaries } from "./service.server";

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
) {
  const ids = candidates.map((p) => p.id);
  if (ids.length < 2) return ids;
  const fallback = (reason: string) => {
    console.info("site_recommendations_fallback", { brand, reason });
    return ids;
  };
  const key = recommendationKey();
  if (!key) return fallback("no_key");
  try {
    // Bound the number of stored version hashes as well as paid requests. A duplicate
    // can consume an attempt but never buys a retry after an error or a closed tab.
    if (!(await take(brand, signal, "ai", 120, 86400))) return fallback("budget");
    if (!(await take(brand, signal, version, 1, 30 * 86400))) return fallback("duplicate");
    return await modelOrder(key, candidates, resolved, signal);
  } catch {
    signal.throwIfAborted();
    return fallback("unavailable_or_invalid");
  }
}

export async function recommend(
  input: unknown,
  brand: SiteBrand,
  signal: AbortSignal,
): Promise<RecommendationResult | null> {
  const { mode, intent, savedIds, profile, currentId } = requestSchema.parse(input);
  const autoEnabled = recommendationsEnabled(brand);
  const empty = { items: [], autoEnabled };
  if (mode === "auto" && !autoEnabled) return empty;
  if (!(await take(brand, signal, "read", 180, 60))) return null;

  const recheck = async (ids: string[], criteria: RecommendationProfile) => {
    // summaries is scoped to *_site_documents (published + available), preserves request
    // order and omits withdrawn IDs. An empty result is final, never an invitation to refill.
    const documents = await summaries(ids, brand, signal);
    const items = eligible(documents.items, criteria, currentId)
      .filter((p) => ids.includes(p.id))
      .slice(0, 3)
      .map((p) => ({ ...p, address: null, features: [] }));
    return { items, profile: criteria, autoEnabled };
  };
  if (savedIds && profile) return recheck(savedIds, profile);

  const signals = distinctSignals(intent.signals);
  if (signals.length < 2 && (!intent.filters.tipo || !intent.filters.finalidade)) return empty;
  const source = await summaries(
    signals.map((s) => s.id),
    brand,
    signal,
  );
  const resolved = resolveIntent(intent, source.items, recommendationPriceRatio(brand));
  if (!resolved) return empty;
  // Same SQL eligibility and complete filter taxonomy as /buscar, applied before pagination.
  const result = await catalog(resolved.profile.filters, brand, signal);
  const candidates = rankCandidates(eligible(result.items, resolved.profile, currentId), resolved);
  if (!candidates.length) return empty;
  const ids = await order(brand, signal, intent.version, candidates, resolved);
  signal.throwIfAborted();
  return recheck(ids, resolved.profile);
}
