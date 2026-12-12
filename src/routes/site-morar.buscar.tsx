import { useRef } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { type SiteCatalog, type SiteSearch } from "@/lib/cordial-site/contract";
import { loadCatalog } from "@/lib/cordial-site/morar-data";
import { preferredSiteOrder, requestedSiteSearch } from "@/lib/cordial-site/search-settings";
import { siteHead, siteMatchData } from "@/lib/cordial-site/morar-seo";
import { ResultsPage } from "@/components/cordial-site/ResultsPage";
import { SiteError, SitePending } from "@/components/cordial-site/SiteShell";
export const Route = createFileRoute("/site-morar/buscar")({
  validateSearch: requestedSiteSearch,
  loaderDeps: ({ search: { visualizacao: _layout, ...search } }) => search,
  loader: async ({ deps, abortController, parentMatchPromise }) => {
    const order = preferredSiteOrder(
      deps.ordem,
      deps.ordem ? undefined : (await parentMatchPromise).loaderData?.settings,
    );
    try {
      return {
        result: await loadCatalog({ ...deps, ordem: order }, abortController.signal),
        order,
        failed: false,
      };
    } catch (error) {
      if (abortController.signal.aborted) throw error;
      return { result: null, order, failed: true };
    }
  },
  head: ({ matches }) =>
    siteHead(
      "Encontre seu imóvel",
      "Busque imóveis por finalidade, cidade, bairro, valor e características.",
      siteMatchData(matches),
      "/site-morar/buscar",
      true,
    ),
  component: function SiteRoute() {
    const loaded = Route.useLoaderData();
    const search = { ...Route.useSearch(), ordem: loaded.order };
    const router = useRouter();
    const confirmed = useRef<{ result: SiteCatalog; search: SiteSearch } | null>(null);
    if (loaded.result) confirmed.current = { result: loaded.result, search };
    return (
      <ResultsPage
        result={
          loaded.result ??
          confirmed.current?.result ?? { items: [], total: 0, page: search.pagina, pageSize: 12 }
        }
        search={search}
        failed={loaded.failed}
        hasPrevious={!!confirmed.current}
        onRetry={() =>
          void router.invalidate({ filter: (match) => match.routeId === "/site-morar/buscar" })
        }
      />
    );
  },
  errorComponent: ({ reset }) => <SiteError reset={reset} />,
  pendingMs: Infinity,
  pendingComponent: SitePending,
});
