import type { SiteBrand } from "./brand";
import { siteChannel } from "./channel.server";
import { SITE_PUBLIC_HOSTS } from "./domains";

// Approved deployment settings for the two public origins only. Runtime flags
// take precedence so either brand can stop the panel or just the model.
const pilot = {
  cordial: { percent: 10, ai: true },
  morar: { percent: 10, ai: true },
};

export function recommendationsDisabled(brand: SiteBrand) {
  return process.env[`${siteChannel(brand).envPrefix}_RECOMMENDATIONS_DISABLED`] === "true";
}

export function recommendationRelease(brand: SiteBrand, origin?: string) {
  const prefix = siteChannel(brand).envPrefix;
  const flag = (suffix: string) => process.env[`${prefix}_RECOMMENDATIONS_${suffix}`];
  const production =
    origin === `https://${SITE_PUBLIC_HOSTS[brand]}` &&
    (process.env[`${prefix}_ENV`] ?? "production") === "production";
  const local =
    origin === `http://${brand}.localhost:5208` &&
    process.env.SITE_AUDIENCE_LOCAL_QA === "true" &&
    process.env.SITE_AUDIENCE_ENV === "qa";
  const off = { percent: 0, ai: false };
  if ((!production && !local) || recommendationsDisabled(brand)) return off;
  const defaults = production ? pilot[brand] : off;
  const percent = Number(flag("PERCENT") ?? defaults.percent);
  const enabled = flag("AUTO") ?? String(defaults.percent > 0);
  if (enabled !== "true" || !Number.isInteger(percent) || percent < 1 || percent > 100) return off;
  return {
    percent: production ? Math.min(percent, defaults.percent) : percent,
    ai: (flag("AI") ?? String(defaults.ai)) === "true",
  };
}

export function recommendationPriceRatio(brand: SiteBrand) {
  const ratio = Number(process.env[`${siteChannel(brand).envPrefix}_RECOMMENDATIONS_PRICE_RATIO`]);
  return ratio >= 1 && ratio <= 1.5 ? ratio : 1.3;
}
