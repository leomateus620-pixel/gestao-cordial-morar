import type { RecommendationProps } from "@/lib/cordial-site/recommendation-client";
import type { Selection } from "./presentation";
import "./trigger.css";

type Mode = "manual" | "auto";

export function mountRecommendations(container: HTMLElement, props: RecommendationProps) {
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.dataset.recommendationsTrigger = "";
  trigger.textContent = "Recomendações pra ti";
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", "site-recommendations");
  const status = document.createElement("span");
  status.className = "cs-sr-only";
  status.setAttribute("role", "status");
  container.replaceChildren(trigger, status);
  const lifetime = new AbortController();
  let request: AbortController | undefined;
  let tried: string | undefined;
  let memory: Selection | undefined;
  let resume: (() => void) | undefined;

  function collapse(returnFocus = false) {
    request?.abort();
    request = undefined;
    container.dataset.state = "collapsed";
    status.textContent = "";
    trigger.hidden = false;
    trigger.setAttribute("aria-expanded", "false");
    trigger.removeAttribute("aria-busy");
    if (returnFocus) trigger.focus({ preventScroll: true });
  }

  async function begin(mode: Mode, replacing?: string) {
    collapse();
    tried = props.intent.version;
    const work = new AbortController();
    request = work;
    const { signal } = work;
    if (mode === "manual") {
      trigger.setAttribute("aria-busy", "true");
      status.textContent = "Buscando recomendações…";
    } else container.dataset.state = "eligible";

    try {
      const { open } = await import("./controller");
      if (signal.aborted) return;
      const opened = await open({
        container,
        signal,
        mode,
        latest: () => props,
        replacing,
        refresh: (id) => void begin("manual", id),
        memory,
        waitForActive: () =>
          new Promise<void>((resolve) => {
            // The parent notifies us when active use resumes. Never poll the catalogue.
            const done = () => {
              clearTimeout(timer);
              signal.removeEventListener("abort", done);
              if (resume === done) resume = undefined;
              resolve();
            };
            const timer = window.setTimeout(done, 12_000);
            resume = done;
            signal.addEventListener("abort", done, { once: true });
          }),
        remember: (list) => {
          memory = list;
        },
        close: collapse,
        revealed: (count) => {
          const keyboard = mode === "manual" && trigger.matches(":focus-visible");
          trigger.hidden = true;
          if (keyboard)
            container
              .querySelector<HTMLButtonElement>("[data-recommendations-close]")
              ?.focus({ preventScroll: true });
          trigger.setAttribute("aria-expanded", "true");
          trigger.removeAttribute("aria-busy");
          container.dataset.state = "presenting";
          status.textContent = count
            ? `${count} ${count === 1 ? "imóvel recomendado" : "imóveis recomendados"}.`
            : "";
        },
      });
      if (signal.aborted || opened) return;
      // A short interaction can postpone the first display without consuming the interval.
      if (mode === "auto" && (!props.eligible || !props.canShow())) tried = undefined;
      collapse();
    } catch {
      if (signal.aborted) return;
      collapse();
      if (mode === "manual") status.textContent = "Não foi possível abrir as recomendações.";
    }
  }

  function update(next: RecommendationProps) {
    const changed =
      props.intent.version !== next.intent.version || props.currentId !== next.currentId;
    // `authorized` now only means this browser can keep the list (storage and locks).
    const revoked = props.authorized && !next.authorized;
    if (changed || revoked || (props.autoEnabled && !next.autoEnabled)) collapse();
    if (revoked || (changed && !next.authorized)) memory = undefined;
    props = next;
    if (props.eligible) resume?.();
    if (request || tried === props.intent.version || lifetime.signal.aborted) return;
    container.dataset.state = "observing";
    if (props.eligible && props.authorized && props.autoEnabled && props.canShow())
      void begin("auto");
  }

  const { signal } = lifetime;
  trigger.addEventListener(
    "click",
    () => {
      if (trigger.hasAttribute("aria-busy")) collapse();
      else void begin("manual");
    },
    { signal },
  );
  window.addEventListener("pagehide", () => collapse(), { signal });
  window.addEventListener("popstate", () => collapse(), { signal });
  window.addEventListener(
    "storage",
    (event) => {
      if (
        event.key === null ||
        (props.authorized && event.key === `${props.brand}:recommendations:state:v1`)
      ) {
        memory = undefined;
        if (container.dataset.state === "presenting") collapse();
      }
    },
    { signal },
  );
  update(props);
  return {
    update,
    destroy() {
      lifetime.abort();
      collapse();
      container.replaceChildren();
    },
  };
}
