import { z } from "zod";
import { searchSchema } from "./contract";
import type { PublicProperty, SiteSearch } from "./contract";

/** UUID changes with the intent, never with a render or API retry. */
export type RecommendationIntent = {
  filters: Partial<SiteSearch>;
  signals: { id: string; kind: "detail" | "favorite" | "view" }[];
  version: string;
};

/** Only the resolved criteria survive presentation. Never persist the source signals. */
export type RecommendationProfile = {
  filters: Partial<SiteSearch>;
  inferredBudget: boolean;
};

export type RecommendationRequest = {
  mode: "auto" | "manual";
  intent: RecommendationIntent;
  currentId?: string;
  personalized?: boolean;
  pilotSlot?: number;
  savedIds?: string[];
  profile?: RecommendationProfile;
};

export type RecommendationResult = {
  items: PublicProperty[];
  profile?: RecommendationProfile;
  autoEnabled: boolean;
  exposure?: number;
  whatsapp?: string;
  health?: "insufficient" | "inventory" | "fallback" | "model" | "deterministic" | "saved";
  reasons?: Record<string, string>;
};

/** Text/reference searches are excluded instead of dropping one of their constraints. */
export const recommendationFiltersSchema = searchSchema
  .strict()
  .refine((f) => !f.q && !f.referencia);
export const recommendationProfileSchema = z.strictObject({
  filters: recommendationFiltersSchema.refine((f) => !!f.tipo && !!f.finalidade),
  inferredBudget: z.boolean(),
});
