import { createRoot } from "react-dom/client";
import type { SiteBrand } from "./brand";
import { SavedCardContext, SiteBrandContext } from "./context";
import { FavoritesPage } from "@/components/cordial-site/FavoritesPage";
import { VisitorSelectionPage } from "@/components/cordial-site/VisitorSelectionPage";

// Only the visitor's IDs are local. The same cards and summary loader check
// publication, availability and price again, including after a page restore.
export function connectCollection(
  shell: HTMLElement,
  brand: SiteBrand,
  kind: "favorites" | "selection",
  signal: AbortSignal,
) {
  const initial = shell.querySelector("main")!;
  const main = initial.cloneNode(false) as HTMLElement;
  main.dataset.collection = kind;
  initial.replaceWith(main);
  const root = createRoot(main);
  root.render(
    <SiteBrandContext.Provider value={brand}>
      <SavedCardContext.Provider value={JSON.parse(shell.dataset.cardSettings!)}>
        {kind === "selection" ? <VisitorSelectionPage /> : <FavoritesPage />}
      </SavedCardContext.Provider>
    </SiteBrandContext.Provider>,
  );
  const refresh = () => {
    if (document.visibilityState === "visible" && !document.querySelector('[role="dialog"]'))
      window.dispatchEvent(new Event(brand + ":availability-refresh"));
  };
  const timer = window.setInterval(refresh, 45000);
  window.addEventListener("focus", refresh, { signal });
  window.addEventListener(
    "pageshow",
    (event) => {
      if (event.persisted) refresh();
    },
    { signal },
  );
  signal.addEventListener("abort", () => {
    clearInterval(timer);
    root.unmount();
    main.replaceWith(initial);
  });
}
