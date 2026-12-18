import type { SiteBrand } from "./brand";
import { siteChannel } from "./channel.server";

export function recommendationsDisabled(brand: SiteBrand) {
  return process.env[`${siteChannel(brand).envPrefix}_RECOMMENDATIONS_DISABLED`] === "true";
}

// Fail closed until the brand has both a release switch and a pilot allocation.
export function recommendationExposure(brand: SiteBrand) {
  const percent = Number(process.env[`${siteChannel(brand).envPrefix}_RECOMMENDATIONS_PERCENT`]);
  return Number.isInteger(percent) && percent >= 1 && percent <= 100 ? percent : 0;
}

export function recommendationsEnabled(brand: SiteBrand) {
  return (
    !recommendationsDisabled(brand) &&
    recommendationExposure(brand) > 0 &&
    process.env[`${siteChannel(brand).envPrefix}_RECOMMENDATIONS_AUTO`] === "true"
  );
}

export function recommendationPriceRatio(brand: SiteBrand) {
  const ratio = Number(process.env[`${siteChannel(brand).envPrefix}_RECOMMENDATIONS_PRICE_RATIO`]);
  return ratio >= 1 && ratio <= 1.5 ? ratio : 1.3;
}

export function recommendationModelEnabled(brand: SiteBrand) {
  return process.env[`${siteChannel(brand).envPrefix}_RECOMMENDATIONS_AI`] === "true";
}
