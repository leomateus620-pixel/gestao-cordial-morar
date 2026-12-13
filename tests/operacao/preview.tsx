import { createBrowserHistory, parseHref } from "@tanstack/history";
import { createRoot } from "react-dom/client";
import { createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AppShell } from "../../src/components/app-shell";
import { Route as Crm } from "../../src/routes/_app.atendimentos";
import { Route as Marketing } from "../../src/routes/_app.marketing";
import { fixtureMetrics } from "../atendimentos/transport-fixture";
import "../../src/styles.css";
const root = createRootRoute();
const app = createRoute({ getParentRoute: () => root, id: "_app", component: AppShell });
const crm = Crm.update({
  id: "/atendimentos",
  path: "/atendimentos",
  getParentRoute: () => app,
} as never);
const marketing = Marketing.update({
  id: "/marketing",
  path: "/marketing",
  getParentRoute: () => app,
} as never);
if (!location.hash) history.replaceState({}, "", location.href + "#/atendimentos?modo=funil");
// Fixture flags belong to the preview, never append them to the last application filter.
const previewHistory = createBrowserHistory({
  parseLocation: () => parseHref(location.hash.slice(1), history.state),
  createHref: (href) => location.pathname + location.search + "#" + href,
});
const router = createRouter({
  routeTree: root.addChildren([app.addChildren([crm, marketing])]),
  history: previewHistory,
  scrollRestoration: true,
});
const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const metrics = { requests: 0, crm: fixtureMetrics };
query.getQueryCache().subscribe((event) => {
  if (event.type === "updated" && event.action.type === "fetch") metrics.requests++;
});
Object.assign(window, {
  metrics,
  // Keep the session and all mounted observers. Change only the synthetic server response.
  async changeGrant(granted: boolean) {
    const url = new URL(location.href);
    if (granted) url.searchParams.delete("role");
    else url.searchParams.set("role", "secretaria");
    history.replaceState(history.state, "", url);
    await query.invalidateQueries({ queryKey: ["marketing", "action-permissions"] });
  },
  cachedSpendScopes() {
    return query
      .getQueryCache()
      .findAll({ queryKey: ["marketing"] })
      .filter(
        (q) =>
          q.meta?.marketingSpend === true ||
          (q.queryKey[1] === "campaigns" && q.queryKey[6] === true) ||
          (q.queryKey[1] === "google-overview" && q.queryKey[5] === true),
      )
      .map((q) => q.queryKey[1]);
  },
});
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={query}>
    <RouterProvider router={router} />
    <Toaster />
  </QueryClientProvider>,
);
