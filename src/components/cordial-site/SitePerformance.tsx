import { useEffect } from "react";
import { startSitePerformance } from "@/lib/cordial-site/site-metrics";
export function SitePerformance() {
  useEffect(startSitePerformance, []);
  return null;
}
