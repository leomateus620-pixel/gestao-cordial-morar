import type { ContactListing } from "@/components/cordial-site/ContactForm";
import { startSiteAnalytics, startSitePerformance } from "./site-metrics";
import { normalizeHomeFields } from "./document-search";
import { rememberPublicProperty } from "../selecoes/recent-store";
import { connectSearchHistory } from "./document-navigation";
import { connectPhotos } from "./document-media";
import { connectSaved } from "./document-saved";
import { contactDraftKey, readInitialVisit, saveContactDraft } from "./contact-draft";
import { trackSiteEvent } from "./experience";

function bindPurpose(form: HTMLFormElement, signal: AbortSignal) {
  const type = form.querySelector<HTMLSelectElement>("[name=tipo]")!;
  const sync = () => {
    const intent = form.querySelector<HTMLInputElement>("[name=finalidade]:checked")?.value;
    if (!intent) return;
    for (const item of type.options) {
      item.hidden = item.disabled = item.dataset[intent] === "false";
      if (item.disabled && item.selected) type.value = "";
    }
  };
  sync();
  form.addEventListener(
    "change",
    (e) => {
      if (e.target instanceof HTMLInputElement && e.target.name === "finalidade") sync();
    },
    { signal },
  );
  signal.addEventListener("abort", () => {
    for (const item of type.options) item.hidden = item.disabled = false;
  });
}

export function start(shell: HTMLElement, load: () => Promise<() => void>) {
  const brand = shell.dataset.siteShell === "morar" ? "morar" : "cordial";
  const measurement = shell.dataset.measurement;
  const listing = JSON.parse(
    shell.querySelector<HTMLElement>("[data-listing]")?.dataset.listing ?? "null",
  ) as ContactListing | null;
  if (measurement) {
    try {
      if (brand === "cordial") startSitePerformance();
      startSiteAnalytics(JSON.parse(measurement));
      shell.dataset.observed = "true";
    } catch {
      /* Optional measurement should never block a search. */
    }
  }
  const actions = new AbortController();
  const signal = actions.signal;
  const status = document.createElement("div");
  status.className = "cs-control-status";
  function pending() {
    status.setAttribute("role", "status");
    status.textContent = "Carregando opções…";
    shell.append(status);
  }
  function failure() {
    status.setAttribute("role", "alert");
    status.textContent = "Não foi possível carregar. Confira sua conexão. ";
    const retry = document.createElement("button");
    retry.innerText = "Tentar novamente";
    retry.onclick = () => location.reload();
    status.append(retry);
    shell.append(status);
  }
  let rendering: Promise<void> | undefined;
  let nextAction: (() => void) | undefined;
  let waitingForFilters = false;
  // A streamed leaf can still be hydrating after the shell effect fired.
  // Release the gesture on the committed control, not on a guessed timeout.
  function resume() {
    if (!nextAction) return;
    const action = nextAction;
    const ready = () =>
      !shell.querySelector(
        "[data-await-controls],.cs-filter-trigger:disabled,.cs-gallery-tile:disabled",
      ) &&
      (!waitingForFilters || shell.querySelector("button.ms-more-filters"));
    if (ready()) {
      action();
      return;
    }
    const observer = new MutationObserver(() => {
      if (!ready()) return;
      observer.disconnect();
      window.clearTimeout(timeout);
      action();
    });
    const timeout = window.setTimeout(() => {
      observer.disconnect();
      failure();
    }, 20000);
    observer.observe(shell, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["disabled", "data-await-controls"],
    });
  }
  function activate(callback?: () => void) {
    if (callback) {
      nextAction = callback;
      pending();
    }
    if (rendering) return;
    rendering = load()
      .then((hydrate) => {
        // Restore exactly the tree delivered by SSR before handing it to React.
        actions.abort();
        status.remove();
        window.addEventListener(
          "site:interactive",
          () => {
            requestAnimationFrame(resume);
          },
          { once: true },
        );
        hydrate();
      })
      .catch(() => {
        rendering = undefined;
        failure();
      });
  }
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  if (connection?.saveData || /^(slow-2g|2g|3g)$/.test(connection?.effectiveType ?? ""))
    shell.dataset.light = "true";
  const prepareSuggestions = () => {
    if (!signal.aborted && shell.querySelector("[data-recommendations-root]"))
      void import("./recommendation-client")
        .then(({ connectRecommendations }) => connectRecommendations(shell, signal))
        .catch(() => {});
  };
  if (document.readyState === "complete") prepareSuggestions();
  else window.addEventListener("load", prepareSuggestions, { once: true, signal });
  connectPhotos(shell, signal);
  connectSearchHistory(shell, brand, listing?.id, signal);
  let collection = false;
  const toggle = connectSaved(shell, brand, signal, (kind) => {
    if (collection) return;
    collection = true;
    void import("./document-collection")
      .then(({ connectCollection }) => {
        if (!signal.aborted) connectCollection(shell, brand, kind, signal);
      })
      .catch(() => activate());
  });
  const home = shell.querySelector<HTMLFormElement>("form[data-site-search]");
  if (home) {
    bindPurpose(home, signal);
    const defaults = JSON.parse(home.dataset.defaults ?? "{}");
    home.addEventListener("formdata", (event) => normalizeHomeFields(event.formData, defaults), {
      signal,
    });
    home.addEventListener(
      "submit",
      (event) => {
        if (navigator.onLine === false) {
          event.preventDefault();
          status.setAttribute("role", "alert");
          status.textContent = "Sem conexão. Seus filtros foram mantidos. ";
          const retry = document.createElement("button");
          retry.textContent = "Tentar novamente";
          retry.onclick = () => home.requestSubmit();
          status.append(retry);
          shell.append(status);
          return;
        }
        status.remove();
        if (brand === "cordial") trackSiteEvent("search_applied", { source: "home" });
      },
      { signal },
    );
  }
  if (listing && brand === "cordial") {
    rememberPublicProperty(listing.id, brand);
    trackSiteEvent("property_open", {
      propertyId: listing.id,
      reference: listing.reference,
      source: "detail",
    });
    shell.dataset.opened = listing.id;
  }
  const dialog = shell.querySelector<HTMLDialogElement>("dialog[data-initial-visit]");
  if (dialog) {
    // Keep Enter from doing a native navigation before the form is hydrated.
    dialog.addEventListener("submit", (event) => event.preventDefault(), { signal });
    signal.addEventListener("abort", () => {
      if (dialog.open) dialog.close();
    });
  }

  async function loadContact() {
    try {
      const { connectContact } = await import("./document-contact");
      return signal.aborted ? null : connectContact(shell, brand, listing, signal);
    } catch {
      if (signal.aborted) return null;
      if (!dialog || !listing) {
        failure();
        return null;
      }
      // WebKit can cache failed dynamic imports. Recover via the full app
      // instead of requesting the same failed entry or reloading the page.
      const key = contactDraftKey("visita", listing.id, brand);
      const notice = document.createElement("p");
      notice.setAttribute("role", "alert");
      notice.className = "cs-form-error";
      notice.textContent = "Não foi possível preparar o envio. Confira a conexão. ";
      const retry = document.createElement("button");
      retry.className = "cs-text-link";
      retry.type = "button";
      retry.textContent = "Tentar novamente";
      retry.onclick = (event) => {
        event.preventDefault();
        activate(() => {
          const buttons = shell.querySelectorAll<HTMLButtonElement>("[data-request-visit]");
          for (const button of buttons) {
            if (button.getClientRects().length) {
              button.click();
              break;
            }
          }
        });
      };
      notice.append(retry);
      dialog.querySelector("[data-contact-root]")?.before(notice);
      signal.addEventListener(
        "abort",
        () => {
          notice.remove();
          saveContactDraft(key, {
            requestId: crypto.randomUUID(),
            values: readInitialVisit(dialog),
          });
        },
        { once: true },
      );
      return null;
    }
  }
  const showContact = shell.querySelector(
    "[data-contact-root],[data-request-visit],[data-request-message]",
  )
    ? loadContact()
    : null;

  const controls =
    "button.cs-filter-trigger,button.cs-gallery-tile,button[data-request-visit],button[data-favorite-id]";
  shell.querySelectorAll<HTMLButtonElement>(controls).forEach((button) => {
    if (!button.disabled) return;
    button.disabled = false;
    const busy = button.getAttribute("aria-busy");
    if (busy) button.setAttribute("aria-busy", "false");
    signal.addEventListener("abort", () => {
      button.disabled = true;
      if (busy) button.setAttribute("aria-busy", busy);
    });
  });
  shell.addEventListener(
    "click",
    (event) => {
      if (!(event.target instanceof Element) || event.defaultPrevented) return;
      const button = event.target.closest<HTMLElement>("button,.ms-more-filters");
      if (
        !button ||
        // A collection can remove its own card before the click bubbles here.
        // Do not toggle the now-detached favorite a second time.
        !shell.contains(button) ||
        button.closest(
          "[data-recommendations],[data-contact-root],[data-collection],.cs-control-status",
        ) ||
        button.matches(".hs-form [type=submit]")
      )
        return;
      if (
        button instanceof HTMLAnchorElement &&
        (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      )
        return;
      event.preventDefault();
      if (toggle(button)) return;
      if (
        dialog &&
        button.matches("[data-request-visit]") &&
        typeof dialog.showModal === "function" &&
        !rendering
      ) {
        if (!dialog.open) dialog.showModal();
        return;
      }
      if (dialog && button.closest("dialog[data-initial-visit]")) {
        if (button.matches(".cs-dialog-close")) dialog.close();
        return;
      }
      if (
        button.matches("[data-request-visit],[data-request-message]") &&
        showContact &&
        !rendering
      ) {
        pending();
        void showContact.then((open) => {
          if (open) {
            status.remove();
            open(button);
          } else failure();
        });
        return;
      }
      const more = button.matches(".ms-more-filters");
      waitingForFilters = more;
      if (more) {
        if (!home?.reportValidity()) return;
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      }
      activate(() => {
        const target = more ? shell.querySelector<HTMLElement>("button.ms-more-filters") : button;
        if (target?.isConnected) {
          target.focus({ preventScroll: true });
          target.click();
        }
      });
    },
    { signal },
  );

  // The visitor may edit several fields before the interactive directory arrives.
  // Replay the final value for each control, including the first sort action.
  const changes = new Map<HTMLInputElement | HTMLSelectElement, string>();
  const change = (event: Event) => {
    const el = event.target;
    if (
      !(el instanceof HTMLInputElement || el instanceof HTMLSelectElement) ||
      el.closest("[data-recommendations],.hs-form,[data-contact-root],[data-collection]")
    )
      return;
    changes.set(el, el.value);
    activate(() => {
      for (const [input, value] of changes) {
        if (!input.isConnected) continue;
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")?.set?.call(
          input,
          value,
        );
        input.dispatchEvent(
          new Event(input instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }),
        );
      }
    });
  };
  shell.addEventListener("input", change, { signal });
  shell.addEventListener("change", change, { signal });
  shell.addEventListener(
    "submit",
    (event) => {
      if (event.target instanceof HTMLFormElement && event.target.matches(".cs-reference-search")) {
        event.preventDefault();
        const form = event.target;
        activate(() => form.requestSubmit());
      }
    },
    { signal },
  );
  const related = shell.querySelector("[data-related-listings]");
  if (related && typeof IntersectionObserver !== "undefined") {
    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries.some((entry) => entry.isIntersecting) &&
          !document.querySelector('[role="dialog"],dialog[open]')
        )
          activate();
      },
      { rootMargin: "180px" },
    );
    observer.observe(related);
    signal.addEventListener("abort", () => observer.disconnect());
  } else if (related) activate();
  if (location.hash.startsWith("#foto-")) activate();
  if (
    shell.querySelector(
      ".cs-property-card,.cs-opening,.ms-opening,.cs-detail-page,.cs-results-page,.cs-directory-controls",
    )
  ) {
    const refresh = () => {
      if (
        !rendering &&
        document.visibilityState === "visible" &&
        !document.querySelector('[role="dialog"],dialog[open],form:focus-within')
      ) {
        window.addEventListener(
          "site:interactive",
          () => requestAnimationFrame(() => window.dispatchEvent(new Event("site:refresh"))),
          { once: true },
        );
        activate();
      }
    };
    const timer = window.setInterval(refresh, 45000);
    window.addEventListener(
      "pageshow",
      (event) => {
        if (event.persisted) refresh();
      },
      { signal },
    );
    signal.addEventListener("abort", () => clearInterval(timer));
  }
  const markReady = () => performance.mark?.("site:controls");
  if (showContact) void showContact.then(markReady);
  else markReady();
}
