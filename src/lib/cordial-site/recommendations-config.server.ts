import type { SiteBrand } from "./brand";
import { siteChannel } from "./channel.server";

export function recommendationsEnabled(brand: SiteBrand) {
  return process.env[`${siteChannel(brand).envPrefix}_RECOMMENDATIONS_AUTO`] === "true";
}

export function recommendationPriceRatio(brand: SiteBrand) {
  const ratio = Number(process.env[`${siteChannel(brand).envPrefix}_RECOMMENDATIONS_PRICE_RATIO`]);
  return ratio >= 1 && ratio <= 1.5 ? ratio : 1.3;
}
