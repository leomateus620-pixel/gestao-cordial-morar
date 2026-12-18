import { getSiteBrand, type SiteBrand } from "./brand";
import { readFavorites } from "./favorites";
import {
  audienceCredentials,
  measureAudienceAction,
  readAudiencePreference,
} from "../site-audience/client";
import { mountRecommendations } from "../../components/recommendations";
import type {
  RecommendationIntent,
  RecommendationRequest,
  RecommendationResult,
} from "./recommendations";
import { rewritePublicInput } from "./routing";
import { rememberSearchCardOrigin, searchNavigationContext } from "./experience";

type Mode = "auto" | "manual";
type Signal = RecommendationIntent["signals"][number];
type Action =
  | "control"
  | "eligible"
  | "inventory"
  | "insufficient"
  | "fallback"
  | "model"
  | "deterministic"
  | "shown"
  | "open"
  | "dismiss"
  | "detail"
  | "whatsapp";
export type RecommendationProps = {
  brand: SiteBrand;
  whatsapp: string;
  canonicalOrigin: string;
  intent: RecommendationIntent;
  intentAt: number;
  currentId?: string;
  eligible: boolean;
  hasContext: boolean;
  canShow: () => boolean;
  authorized: boolean;
  autoEnabled: boolean;
  setAuthorized: (allow: boolean) => boolean;
  clearIntent: () => void;
  request: (input: RecommendationRequest, signal: AbortSignal) => Promise<RecommendationResult>;
  track: (event: Action, mode: Mode, selectionId: string, propertyId?: string) => void;
};

const ttl = 30 * 60_000;
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const fresh = (filters: RecommendationIntent["filters"] = {}): RecommendationIntent => ({
  filters,
  signals: [],
  version: crypto.randomUUID(),
});
const strength = { favorite: 3, detail: 2, view: 1 };

function trackEvents(brand: SiteBrand) {
  // A manual reopening is a new operation. No selection IDs or signal history
  // are sent to analytics. The existing queue keeps event UUIDs on retries.
  const seen = new Set<string>();
  return (event: Action, mode: Mode, selection: string, propertyId?: string) => {
    if (event === "open") seen.clear();
    const key = [event, mode, selection, propertyId].join("/");
    if (seen.has(key)) return;
    seen.add(key);
    const placement = mode === "auto" ? "suggestion_auto" : "suggestion_manual";
    if (event === "detail" && propertyId)
      measureAudienceAction(brand, { kind: "property_click", placement, propertyId });
    if (event === "whatsapp" && propertyId)
      measureAudienceAction(brand, { kind: "whatsapp_click", placement, propertyId });
    if (event !== "whatsapp" && event !== "detail") {
      measureAudienceAction(brand, {
        kind: `recommendation_${event}`,
        placement,
      });
    }
  };
}

export function connectRecommendations(shell: HTMLElement, signal: AbortSignal) {
  const root = shell.querySelector<HTMLElement>("[data-recommendations-root]");
  if (signal.aborted || !root || !root.isConnected || !crypto.randomUUID) return;
  const brand = shell.dataset.siteShell === "morar" ? "morar" : "cordial";
  const config = getSiteBrand(brand);
  const prefix = brand + ":recommendations:";
  const preference = prefix + "preference:v1";
  const visit = prefix + "visit:v2";
  let revoked = false;
  function allowed() {
    try {
      return (
        !revoked &&
        localStorage.getItem(preference) === "granted" &&
        readAudiencePreference(brand)?.choice !== "denied" &&
        localStorage.getItem(brand + ":analytics-consent") !== "denied" &&
        !(navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl
      );
    } catch {
      return false;
    }
  }
  let authorized = allowed();
  let intent = fresh();
  let intentAt = Date.now();
  let reading = 0;
  let active = 0;
  let visitWritable = false;
  let lastActive = Date.now();
  let blocked = false;
  let currentId: string | undefined;
  let route = "";
  let bound = "";
  let lastInput = -Infinity;
  let stableSince = performance.now();
  let lastTick = stableSince;
  let busyUntil = 0;
  let leaving = false;
  let pressing = false;
  let ui: ReturnType<typeof mountRecommendations> | undefined;
  let displayedEligibility = false;
  const track = trackEvents(brand);
  let work = new AbortController();
  const abort = () => {
    work.abort();
    work = new AbortController();
  };
  const discard = () => {
    abort();
    intent = fresh();
    intentAt = Date.now();
    reading = active = 0;
    blocked = false;
    stableSince = performance.now();
    try {
      sessionStorage.removeItem(visit);
    } catch {
      /* optional */
    }
  };
  const save = () => {
    if (!authorized || !allowed()) return;
    try {
      const data = JSON.stringify({ intent, intentAt, active, lastActive, blocked });
      sessionStorage.setItem(visit, data);
      visitWritable = sessionStorage.getItem(visit) === data;
    } catch {
      visitWritable = false;
    }
  };
  function restore() {
    if (!authorized) return;
    try {
      const v = JSON.parse(sessionStorage.getItem(visit) ?? "null");
      if (
        !v ||
        !(Date.now() >= v.lastActive && Date.now() - v.lastActive < ttl) ||
        !(v.active >= 0 && v.active <= 11000) ||
        !Number.isSafeInteger(v.intentAt) ||
        v.intentAt > Date.now() ||
        !uuid.test(v.intent.version) ||
        !v.intent.filters ||
        v.intent.filters.q ||
        v.intent.filters.referencia ||
        !Array.isArray(v.intent.signals) ||
        v.intent.signals.length > 12 ||
        !v.intent.signals.every((s: Signal) => uuid.test(s.id) && Object.hasOwn(strength, s.kind))
      )
        return;
      intent = v.intent;
      intentAt = v.intentAt;
      active = v.active;
      lastActive = v.lastActive;
      blocked = !!v.blocked;
    } catch {
      /* malformed storage cannot authorize a presentation */
    }
  }
  restore();
  function add(id: string, kind: Signal["kind"]) {
    if (!authorized || !allowed() || blocked || !uuid.test(id)) return;
    const old = intent.signals.find((s) => s.id === id);
    if (
      old &&
      (strength[old.kind] > strength[kind] || (old.kind === kind && intent.signals.at(-1) === old))
    )
      return;
    abort();
    intent = {
      ...intent,
      version: crypto.randomUUID(),
      signals: [...intent.signals.filter((s) => s.id !== id).slice(-11), { id, kind }],
    };
    stableSince = performance.now();
    intentAt = lastActive = Date.now();
    save();
  }

  const visible = () => !leaving && document.visibilityState === "visible" && document.hasFocus();
  const busy = () =>
    pressing ||
    root.dataset.navigating === "true" ||
    !!document.querySelector(
      "dialog[open],[aria-modal=true],[role=dialog][data-state=open],details[open],form:focus-within,input:focus,textarea:focus,select:focus,[contenteditable=true]:focus,[data-state=open][role=combobox],video:fullscreen",
    );
  const enabled = () =>
    root.dataset.autoEnabled === "true" && !location.pathname.endsWith("/privacidade");
  const path = () => location.pathname + location.search;
  function canShow() {
    const now = performance.now();
    return (
      !signal.aborted &&
      root!.isConnected &&
      !root!.hidden &&
      route === path() &&
      !blocked &&
      authorized &&
      enabled() &&
      allowed() &&
      visitWritable &&
      typeof navigator.locks?.request === "function" &&
      active >= 11000 &&
      now - lastInput <= 3500 &&
      now - stableSince >= 900 &&
      now >= busyUntil &&
      visible() &&
      !busy()
    );
  }
  async function request(
    input: RecommendationRequest,
    cancel: AbortSignal,
  ): Promise<RecommendationResult> {
    if (authorized && !allowed()) throw new Error("Permissão revogada");
    if (!input.savedIds && (blocked || input.intent.version !== intent.version))
      return { items: [], autoEnabled: enabled() };
    const controller = new AbortController();
    const epoch = work.signal;
    const stop = () => controller.abort();
    if (cancel.aborted || epoch.aborted) stop();
    cancel.addEventListener("abort", stop, { once: true });
    epoch.addEventListener("abort", stop, { once: true });
    const timeout = window.setTimeout(stop, 10000);
    try {
      const response = await fetch(config.apiBase + "/recommendations", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        referrerPolicy: "no-referrer",
        cache: "no-store",
        credentials: audienceCredentials(brand),
        body: JSON.stringify({ ...input, personalized: authorized && allowed() }),
      });
      if (!response.ok) throw new Error("Sugestões indisponíveis");
      const result = await response.json();
      if (
        controller.signal.aborted ||
        (authorized && !allowed()) ||
        route !== path() ||
        !Array.isArray(result?.items) ||
        result.items.length > 3 ||
        !result.items.every((item: { id: string }) => uuid.test(item.id))
      )
        throw new Error("Resposta indisponível");
      return result;
    } finally {
      clearTimeout(timeout);
      cancel.removeEventListener("abort", stop);
      epoch.removeEventListener("abort", stop);
    }
  }
  function setAuthorized(allow: boolean) {
    revoked = !allow;
    try {
      localStorage.setItem(preference, allow ? "granted" : "denied");
    } catch {
      revoked = true;
      try {
        localStorage.removeItem(preference);
      } catch {
        /* blocked */
      }
    }
    sync();
    return authorized;
  }
  function update(force = false) {
    const f = intent.filters;
    const hasContext =
      !blocked &&
      f.fotos !== "nao" &&
      !!(
        (f.tipo && f.finalidade && (f.precoMax != null || f.valorModo === "consulte")) ||
        intent.signals.filter((s) => s.kind !== "view").length >= 2
      );
    const eligible = hasContext && canShow();
    if (!hasContext && canShow()) track("insufficient", "auto", intent.version);
    if (!force && displayedEligibility === eligible) return;
    displayedEligibility = eligible;
    const props: RecommendationProps = {
      brand,
      whatsapp: root!.dataset.whatsapp ?? "",
      canonicalOrigin: root!.dataset.origin || location.origin,
      intent,
      intentAt,
      currentId,
      eligible,
      hasContext,
      canShow,
      authorized,
      autoEnabled: enabled(),
      setAuthorized,
      clearIntent: () => {
        discard();
        update(true);
      },
      request,
      track,
    };
    if (ui) ui.update(props);
    else ui = mountRecommendations(root!, props);
  }

  const cards = new Map<Element, number>();
  const observer =
    typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver(
          (entries) => {
            for (const e of entries) {
              if (e.isIntersecting && e.intersectionRatio >= 0.65) cards.set(e.target, 0);
              else cards.delete(e.target);
            }
          },
          { threshold: 0.65 },
        );
  function pruneFavorites() {
    if (!authorized || !intent.signals.some((s) => s.kind === "favorite")) return;
    const current = readFavorites(brand);
    const signals = intent.signals.filter((s) => s.kind !== "favorite" || current.includes(s.id));
    if (signals.length === intent.signals.length) return;
    abort();
    intent = { ...intent, signals, version: crypto.randomUUID() };
    stableSince = performance.now();
    intentAt = Date.now();
    save();
    update(true);
  }
  function sync() {
    if (signal.aborted) return;
    const auth = allowed();
    if (authorized !== auth) {
      authorized = auth;
      discard();
      bound = "";
    }
    if (root!.dataset.navigating === "true") {
      bound = "";
      abort();
      update(true);
      return;
    }
    const listing = shell.querySelector<HTMLElement>(".cs-detail-page[data-listing]");
    const id = listing ? JSON.parse(listing.dataset.listing!).id : undefined;
    const filters = shell.querySelector<HTMLElement>("[data-recommendation-filters]")?.dataset
      .recommendationFilters;
    const relative = location.pathname.replace(/^\/site(?:-morar)?(?=\/|$)/, "");
    const supported =
      !!listing ||
      ["", "/", "/buscar", "/favoritos", "/selecao", "/bairros", "/privacidade"].includes(relative);
    root!.hidden = !supported;
    const next = JSON.stringify([path(), id, filters, authorized, enabled()]);
    if (next === bound) return;
    abort();
    bound = next;
    route = path();
    currentId = id;
    if (filters !== undefined || relative === "/buscar") {
      const applied = JSON.parse(filters ?? "null");
      if (!applied || blocked || JSON.stringify(applied) !== JSON.stringify(intent.filters)) {
        intent = fresh(applied ?? {});
        intentAt = Date.now();
        blocked = !applied;
        reading = active = 0;
      }
    }
    stableSince = performance.now();
    reading = 0;
    pruneFavorites();
    cards.clear();
    observer?.disconnect();
    if (authorized && supported && !blocked) {
      shell.querySelectorAll("[data-recommendation-card]").forEach((c) => observer?.observe(c));
      save();
    }
    update(true);
  }
  sync();
  const changes = new MutationObserver(sync);
  changes.observe(shell, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: [
      "data-listing",
      "data-recommendation-filters",
      "data-navigating",
      "data-auto-enabled",
    ],
  });
  window.addEventListener(
    "storage",
    (event) => {
      sync();
      if (!event.key || event.key === config.favoritesKey) pruneFavorites();
    },
    { signal },
  );
  window.addEventListener(config.favoritesEvent, pruneFavorites, { signal });
  const input = (event: Event) => {
    if (
      !authorized ||
      !visible() ||
      (event.target instanceof Element && event.target.closest("[data-recommendations]"))
    )
      return;
    if (Date.now() - lastActive >= ttl || Date.now() < lastActive) {
      discard();
      bound = "";
      sync();
    }
    const now = performance.now();
    if (now - lastInput > 3500) lastTick = now;
    lastInput = now;
    lastActive = Date.now();
    if (event.type !== "pointermove") busyUntil = now + 750;
  };
  for (const event of ["pointermove", "pointerdown", "wheel", "keydown", "touchmove"]) {
    window.addEventListener(event, input, { signal, passive: true });
  }
  window.addEventListener(
    "pointerdown",
    () => {
      pressing = true;
    },
    { signal },
  );
  for (const event of ["pointerup", "pointercancel", "blur"])
    window.addEventListener(
      event,
      () => {
        pressing = false;
      },
      { signal },
    );
  window.addEventListener(
    "scroll",
    () => {
      reading = 0;
      busyUntil = performance.now() + 600;
      cards.forEach((_, el) => cards.set(el, 0));
    },
    { signal, passive: true },
  );
  shell.addEventListener(
    "click",
    (event) => {
      if (!(event.target instanceof Element)) return;
      if (
        currentId &&
        visible() &&
        event.isTrusted &&
        event.target.closest(".cs-gallery-tile,.cs-detail-section summary")
      ) {
        add(currentId, "detail");
        update(true);
      }
      const button = event.target.closest<HTMLElement>("[data-favorite-id]");
      const id = button?.dataset.favoriteId;
      if (id && authorized)
        queueMicrotask(() => {
          if (signal.aborted) return;
          if (readFavorites(brand).includes(id)) add(id, "favorite");
          else pruneFavorites();
          update(true);
        });
      const link = event.target.closest<HTMLAnchorElement>(
        "[data-recommendations] a[data-public-property]",
      );
      if (
        link &&
        !event.defaultPrevented &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey &&
        link.origin === location.origin
      ) {
        const internal = (url: URL) => rewritePublicInput(url, undefined, brand) ?? url;
        const here = internal(new URL(location.href));
        const context = searchNavigationContext(
          internal(new URL(link.href)).pathname,
          here.pathname + here.search,
          brand,
        );
        if (context) rememberSearchCardOrigin(context);
      }
    },
    { signal },
  );
  function pause() {
    reading = 0;
    lastInput = -Infinity;
    pressing = false;
    cards.forEach((_, el) => cards.set(el, 0));
    save();
    update();
  }
  window.addEventListener("blur", pause, { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (!visible()) pause();
      else sync();
    },
    { signal },
  );
  window.addEventListener(
    "pagehide",
    () => {
      leaving = true;
      abort();
      pause();
    },
    { signal },
  );
  window.addEventListener(
    "pageshow",
    (e) => {
      if (e.persisted) {
        leaving = false;
        bound = "";
        restore();
        sync();
      }
    },
    { signal },
  );
  const timer = window.setInterval(() => {
    const now = performance.now();
    const elapsed = Math.max(0, Math.min(500, now - lastTick));
    lastTick = now;
    if (
      !authorized ||
      blocked ||
      root.hidden ||
      root.dataset.state === "presenting" ||
      !visible() ||
      now - lastInput > 3500 ||
      busy()
    ) {
      reading = 0;
      update();
      return;
    }
    active = Math.min(11000, active + elapsed);
    if (now >= busyUntil) {
      if (currentId && reading < 2500) {
        reading += elapsed;
        if (reading >= 2500) {
          add(currentId, "detail");
          update(true);
        }
      }
      // On a desktop grid, simply exposing an entire row is not three votes.
      for (const [el, ms] of cards) {
        const focused =
          el.matches(":focus-within") ||
          (matchMedia("(hover: hover)").matches && el.matches(":hover"));
        const dwell = focused ? ms + elapsed : 0;
        cards.set(el, dwell);
        if (dwell >= 2500 && ms < 2500) {
          add((el as HTMLElement).dataset.recommendationCard!, "view");
          update(true);
        }
      }
    }
    update();
  }, 250);
  signal.addEventListener(
    "abort",
    () => {
      save();
      abort();
      changes.disconnect();
      observer?.disconnect();
      clearInterval(timer);
      ui?.destroy();
      delete root.dataset.state;
      root.hidden = false;
    },
    { once: true },
  );
}
