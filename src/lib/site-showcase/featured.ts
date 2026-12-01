import { z } from "zod";
import type { SiteBrand } from "@/lib/cordial-site/brand";

export const FEATURED_TREATMENT_VERSION = "faithful-tone-v1";
export const FEATURED_PHOTO_COUNT = 3;
export const FEATURED_PROPERTY_COUNT = 5;
export const FEATURED_SCHEDULE = { prepareDow: 5, prepareHour: 18, activateHour: 6 };
export { applyTone, tonePlanSchema, type TonePlan } from "@/lib/imoveis/photo-treatment";

export const featuredPolicySchema = z.object({
  enabled: z.boolean().default(false),
  authorizedAt: z.string().datetime(),
  authorizedBy: z.string().uuid().nullable(),
  authorization: z.string().min(10).max(1000),
  treatment: z.literal(FEATURED_TREATMENT_VERSION),
});
export type FeaturedPolicy = z.infer<typeof featuredPolicySchema>;

export function featuredAdapter(brand: SiteBrand) {
  if (brand !== "cordial" && brand !== "morar") throw new Error("Marca inválida.");
  const base = `${brand}_site_featured`;
  return {
    weeks: `${base}_weeks`,
    items: `${base}_items`,
    photos: `${base}_photos`,
    events: `${base}_events`,
    settings: `${brand}_site_showcase_settings`,
    media: `${brand}_site_authorized_media`,
    authorized: `${base}_authorized_photos`,
    bucket: `${brand}-showcase`,
    plan: `${base}_plan`,
    claim: `${base}_claim`,
    activate: `${base}_activate`,
    active: `${base}_active`,
  };
}

/** New eligible properties first; use recent ones only when the available pool is too small. */
export function rotateFeatured<T extends { id: string; publishedAt: string; cover: unknown }>(
  pool: T[],
  recentlyUsed: string[],
): T[] {
  const recent = new Set(recentlyUsed);
  const unique = [...new Map(pool.filter((p) => p.cover).map((p) => [p.id, p])).values()];
  return unique
    .sort(
      (a, b) =>
        Number(recent.has(a.id)) - Number(recent.has(b.id)) ||
        b.publishedAt.localeCompare(a.publishedAt) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, FEATURED_PROPERTY_COUNT);
}
