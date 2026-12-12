import { useEffect } from "react";
import type { SiteBrand } from "@/lib/cordial-site/brand";
import { startSiteAnalytics, type SiteMeasurement } from "@/lib/cordial-site/site-metrics";
export function SiteAnalytics({ settings }: { settings: SiteMeasurement; brand?: SiteBrand }) {
  useEffect(() => startSiteAnalytics(settings), [settings]);
  return null;
}
