import { getSiteBrand, type SiteBrand } from "./brand";
import {
  readSearchCardOrigin,
  readSearchCardScroll,
  readSearchOriginContext,
  rememberSearchCardOrigin,
  searchNavigationContext,
  searchReturnPath,
} from "./experience";
import { externalSitePath, rewritePublicInput } from "./routing";

function sameTab(link: HTMLAnchorElement, event: MouseEvent) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    (!link.target || link.target === "_self") &&
    link.origin === location.origin
  );
}

// A document navigation has no router state. Only a same-tab click from the
// matching catalogue can carry its return path across this one navigation.
export function connectSearchHistory(
  shell: HTMLElement,
  brand: SiteBrand,
  listingId: string | undefined,
  signal: AbortSignal,
) {
  const key = brand + ":search:departure";
  const internal = (url: URL) => rewritePublicInput(url, undefined, brand) ?? url;
  const here = internal(new URL(location.href));
  const source = here.pathname + here.search;
  const base = getSiteBrand(brand).basePath;
  if (here.pathname === base + "/buscar") {
    const restore = () => {
      const id = readSearchCardOrigin(brand);
      if (!id) return;
      const link = shell.querySelector<HTMLElement>('a[data-public-property="' + id + '"]');
      const top = readSearchCardScroll(brand);
      if (
        !document.activeElement ||
        document.activeElement === document.body ||
        document.activeElement === link
      ) {
        if (top !== null) window.scrollTo({ top, behavior: "instant" });
        (link ?? shell.querySelector<HTMLElement>("[data-recommendations-trigger]"))?.focus({
          preventScroll: true,
        });
      }
    };
    requestAnimationFrame(restore);
    window.addEventListener("pageshow", restore, { signal });
    shell.addEventListener(
      "click",
      (event) => {
        const link =
          event.target instanceof Element &&
          event.target.closest<HTMLAnchorElement>("a[data-public-property]");
        if (!link || !sameTab(link, event)) return;
        const context = searchNavigationContext(
          internal(new URL(link.href)).pathname,
          source,
          brand,
        );
        if (!context || context.propertyId !== link.dataset.publicProperty) return;
        rememberSearchCardOrigin(context);
        try {
          sessionStorage.setItem(key, JSON.stringify({ ...context, at: Date.now() }));
        } catch {
          /* History restoration is optional. */
        }
      },
      { signal },
    );
  }
  const back = shell.querySelector<HTMLAnchorElement>("a[data-search-return]");
  if (!listingId || !back) return;
  try {
    const entry = JSON.parse(sessionStorage.getItem(key) ?? "null");
    sessionStorage.removeItem(key);
    const nav = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (
      entry &&
      nav?.type === "navigate" &&
      document.referrer &&
      entry.brand === brand &&
      entry.propertyId === listingId &&
      typeof entry.path === "string" &&
      searchReturnPath(entry.path, brand) === entry.path &&
      Date.now() - entry.at < 60000
    ) {
      const ref = internal(new URL(document.referrer));
      if (
        ref.origin === location.origin &&
        ref.pathname === base + "/buscar" &&
        ref.pathname + ref.search === entry.path
      )
        history.replaceState(
          {
            ...history.state,
            publicSiteSearch: { brand, propertyId: listingId, path: entry.path },
          },
          "",
        );
    }
  } catch {
    /* The link always has a safe catalogue fallback. */
  }
  const context = readSearchOriginContext(listingId, brand);
  if (!context) return;
  const original = back.href;
  back.href = externalSitePath(context.path, brand);
  signal.addEventListener("abort", () => {
    back.href = original;
  });
  back.addEventListener(
    "click",
    (event) => {
      if (!sameTab(back, event)) return;
      event.preventDefault();
      history.back();
    },
    { signal },
  );
}
