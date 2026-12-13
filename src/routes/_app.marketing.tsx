import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { marketingSearchSchema, marketingQueryRanges } from "@/lib/marketing/query-state";
import {
  MarketingDashboard,
  type MarketingDashboardQuery,
} from "@/components/marketing/MarketingDashboard";
import { RequireModuleAccess } from "@/components/auth/RequireModuleAccess";
import { useMarketing } from "@/hooks/useMarketing";
import { useApp } from "@/store/app-store";
import { useMarketingActions } from "@/hooks/useMarketingActions";
export const Route = createFileRoute("/_app/marketing")({
  head: () => ({ meta: [{ title: "Marketing | Gestão Cordial" }] }),
  validateSearch: (search) => marketingSearchSchema.parse(search),
  component: Page,
});
function Page() {
  return (
    <RequireModuleAccess module="marketing">
      <MarketingPageInner />
    </RequireModuleAccess>
  );
}
function MarketingPageInner() {
  const globalAgency = useApp((state) => state.agency),
    query = Route.useSearch(),
    navigate = Route.useNavigate();
  const agency = query.agency ?? globalAgency;
  const setAgency = useApp((state) => state.setAgency);
  useEffect(() => {
    if (query.agency && globalAgency !== query.agency) setAgency(query.agency);
  }, [globalAgency, query.agency, setAgency]);
  const range = marketingQueryRanges(query);
  const compare = query.comparison !== "off" && !query.history;
  const actions = useMarketingActions();
  const hasFinance =
    agency === "todas"
      ? actions.can("financial_report", "cordial") && actions.can("financial_report", "morar")
      : actions.can("financial_report", agency);
  const {
    campaigns,
    total,
    analytics,
    order,
    resolvedPage,
    financialVisible,
    isLoading,
    isRefreshing,
    isError,
  } = useMarketing(
    {
      imobiliaria: agency === "todas" ? null : agency,
      analysis: true,
      history: query.history,
      observed: query.observed,
      sort: query.sort,
      since: compare ? range.previous.since : range.current.since,
      until: range.current.until,
      currentSince: range.current.since,
      previousUntil: compare ? range.previous.until : undefined,
      accountId: query.accountId || null,
      page: query.area === "campaigns" ? query.page : 1,
      pageSize: 25,
      search: query.search,
      platform: query.platform || null,
      status: query.status || null,
    },
    {
      enabled: query.platform !== "google" && query.area !== "wallet" && actions.isSuccess,
      financialGrant: hasFinance,
    },
  );
  useEffect(() => {
    if (
      query.area === "campaigns" &&
      resolvedPage &&
      resolvedPage !== query.page &&
      query.platform !== "google"
    )
      void navigate({
        search: (prev) => ({ ...prev, page: resolvedPage }),
        replace: true,
        resetScroll: false,
      });
  }, [query.area, query.page, query.platform, resolvedPage, navigate]);
  function updateQuery(next: MarketingDashboardQuery) {
    void navigate({
      search: { ...next, agency: next.agency ?? agency },
      replace: next.search !== query.search || next.leadSearch !== query.leadSearch,
      resetScroll: false,
    });
  }
  if (actions.isError)
    return (
      <section className="op-surface rounded-2xl p-5" role="alert">
        <h1 className="font-semibold">Não foi possível verificar seu acesso ao Marketing.</h1>
        <button className="min-h-11 underline" onClick={() => void actions.refetch()}>
          Tentar novamente
        </button>
      </section>
    );
  return (
    <MarketingDashboard
      campaigns={campaigns}
      ranges={range}
      agency={agency}
      query={query}
      onQueryChange={updateQuery}
      total={total}
      analytics={analytics}
      order={order}
      pageSize={25}
      isLoading={isLoading || actions.isPending}
      isRefreshing={isRefreshing}
      isError={isError}
      canViewFinancialInsights={hasFinance && (query.platform === "google" || financialVisible)}
    />
  );
}
