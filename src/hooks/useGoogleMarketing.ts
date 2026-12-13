import { marketingQueryRanges } from "@/lib/marketing/query-state";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useSession } from "@/lib/auth-mock";
import { getGoogleMarketingOverview } from "@/lib/marketing/google-overview.functions";
import type { MarketingDashboardQuery } from "@/lib/marketing/query-state";
import type { MarketingAgencyId } from "@/types/marketing";

export function useGoogleMarketing(
  agency: MarketingAgencyId | "todas",
  filters: MarketingDashboardQuery,
  range: { since: string; until: string },
  financial: boolean,
  enabled = true,
) {
  const session = useSession();
  const load = useServerFn(getGoogleMarketingOverview);
  const selectedSort = filters.googleSort ?? "name_asc";
  const metricSort = [
    "cost_desc",
    "impressions_desc",
    "clicks_desc",
    "conversions_desc",
    "ctr_desc",
    "cpc_desc",
    "cost_per_conversion_desc",
  ].includes(selectedSort);
  const financialSort = ["cost_desc", "cpc_desc", "cost_per_conversion_desc"].includes(
    selectedSort,
  );
  const sortAllowed =
    (!metricSort || (agency !== "todas" && Boolean(filters.accountId))) &&
    (!financialSort || financial);
  const scope = {
    agency: agency === "todas" ? null : agency,
    accountId: filters.accountId || null,
    analysis: true,
    history: filters.history,
    observed: filters.observed,
    previous:
      filters.comparison === "off" || filters.history
        ? undefined
        : marketingQueryRanges(filters).previous,
    selectedId: filters.googleCampaignId || undefined,
    since: range.since,
    until: range.until,
    search: filters.search,
    status: filters.status || null,
    page: filters.area === "overview" ? 1 : filters.page,
    pageSize: 25,
    sort: sortAllowed ? selectedSort : ("name_asc" as const),
  };
  const query = useQuery({
    queryKey: ["marketing", "google-overview", session?.id, session?.perfil, scope, financial],
    queryFn: ({ signal }) => load({ data: scope, signal }),
    enabled: enabled && Boolean(session) && session?.perfil !== "meta_reviewer",
    staleTime: 30_000,
    // The current page already contains this campaign. Keep the gallery mounted so
    // the return action restores the exact button and scroll. Never reuse other scopes.
    placeholderData: (previous, previousQuery) => {
      if (!previous) return;
      const old = previousQuery?.queryKey;
      const prior = old?.[4] as typeof scope | undefined;
      if (
        !prior ||
        old?.[2] !== session?.id ||
        old?.[3] !== session?.perfil ||
        old?.[5] !== financial
      )
        return;
      if (
        JSON.stringify({ ...prior, selectedId: undefined }) !==
        JSON.stringify({ ...scope, selectedId: undefined })
      )
        return;
      if (
        previous.page === scope.page &&
        (!scope.selectedId || previous.items.some((item) => item.id === scope.selectedId))
      )
        return previous;
    },
    refetchInterval: (query) => (query.state.data?.coverage === "pending" ? 60 * 60_000 : false),
  });
  return { query, sortAllowed };
}
