import type { SiteSettings } from "./contract";
import { HOME_FEATURED_LIMIT } from "./home-selection";
import { siteOrderLabels } from "./search-settings";

export const siteSurfaceLabels = {
  home: "Página inicial",
  results: "Resultados da busca",
  detail: "Página do imóvel",
} as const;

export function siteSettingsChangeSummary(before: SiteSettings, after: SiteSettings) {
  const changed = (...keys: (keyof SiteSettings)[]) =>
    keys.some((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
  const visibilityChanges = (Object.keys(siteSurfaceLabels) as (keyof typeof siteSurfaceLabels)[])
    .filter(
      (surface) =>
        JSON.stringify(before.visibility[surface]) !== JSON.stringify(after.visibility[surface]),
    )
    .map((surface) => `Exibição em ${siteSurfaceLabels[surface].toLowerCase()}`);
  const count = Array.from(
    { length: HOME_FEATURED_LIMIT },
    (_, index) =>
      (after.featuredPropertyIds[index] ?? null) !== (before.featuredPropertyIds[index] ?? null),
  ).filter(Boolean).length;
  return [
    ...(before.featuredMode !== after.featuredMode
      ? [after.featuredMode === "editorial" ? "Seleção da equipe" : "Seleção automática"]
      : []),
    ...(count
      ? [
          `${count} ${count === 1 ? "posição de destaque alterada" : "posições de destaque alteradas"}`,
        ]
      : []),
    ...(before.searchDefaultOrder !== after.searchDefaultOrder
      ? [`Busca por ${siteOrderLabels[after.searchDefaultOrder].toLowerCase()}`]
      : []),
    ...visibilityChanges,
    ...(changed("heroPropertyId") ? ["Capa principal atualizada"] : []),
    ...(changed("featuredMix") ? ["Vagas da seleção automática atualizadas"] : []),
    ...(changed("banners") ? ["Campanhas e banners atualizados"] : []),
    ...(changed("quickSearches", "searchTypes", "priceSteps")
      ? ["Filtros e atalhos da busca atualizados"]
      : []),
    ...(changed(
      "about",
      "brand",
      "tagline",
      "creci",
      "phone",
      "whatsapp",
      "email",
      "address",
      "hours",
      "instagram",
      "facebook",
      "youtube",
      "tiktok",
      "linkedin",
      "links",
      "privacy",
    )
      ? ["Identidade, contatos ou conteúdo institucional atualizados"]
      : []),
    ...(changed(
      "homeTitle",
      "homeDescription",
      "socialImageUrl",
      "seoOverrides",
      "analyticsMeasurementId",
      "analyticsManualEventsOnly",
      "gtmContainerId",
      "googleSiteVerification",
      "bingSiteVerification",
    )
      ? ["SEO ou medição atualizados"]
      : []),
  ];
}
