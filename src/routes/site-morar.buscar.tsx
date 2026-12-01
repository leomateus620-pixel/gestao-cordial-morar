import { createFileRoute } from "@tanstack/react-router";
import { preferredSiteOrder, requestedSiteSearch } from "@/lib/cordial-site/search-settings";
import { loadCatalog } from "@/lib/cordial-site/morar-data";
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
    return { order, result: await loadCatalog({ ...deps, ordem: order }, abortController.signal) };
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
    const { order, result } = Route.useLoaderData();
    return <ResultsPage result={result} search={{ ...Route.useSearch(), ordem: order }} />;
  },
  errorComponent: ({ reset }) => <SiteError reset={reset} />,
  pendingComponent: SitePending,
});
