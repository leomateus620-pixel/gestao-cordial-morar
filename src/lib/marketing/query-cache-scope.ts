import type { MarketingQuery } from "./marketing.functions";

/** Previous data is only safe to show while the user and ad-account scope match. */
export function sameMarketingPlaceholderScope(
  previous: MarketingQuery | undefined,
  next: MarketingQuery,
): boolean {
  return Boolean(
    previous &&
    previous.imobiliaria === next.imobiliaria &&
    previous.accountId === next.accountId &&
    previous.platform === next.platform &&
    previous.since === next.since &&
    previous.until === next.until &&
    previous.currentSince === next.currentSince &&
    previous.previousUntil === next.previousUntil &&
    previous.search === next.search &&
    previous.status === next.status &&
    previous.campaignId === next.campaignId &&
    previous.page === next.page &&
    previous.pageSize === next.pageSize &&
    previous.sort === next.sort &&
    previous.analysis === next.analysis &&
    previous.history === next.history &&
    previous.observed === next.observed,
  );
}
