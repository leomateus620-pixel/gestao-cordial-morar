import type { RecommendationProps } from "@/lib/cordial-site/recommendation-client";
import { publicPropertySchema } from "@/lib/cordial-site/contract";
import { recommendationProfileSchema } from "@/lib/cordial-site/recommendations";
import { eligible } from "@/lib/cordial-site/recommendations-engine";
import { createPresentationStore, stateKey, type Selection } from "./presentation";
import { createPanel, contact } from "./panel";

type Session = {
  container: HTMLElement;
  signal: AbortSignal;
  mode: "auto" | "manual";
  latest: () => RecommendationProps;
  waitForActive: () => Promise<void>;
  memory?: Selection;
  remember: (list?: Selection) => void;
  close: (returnFocus?: boolean) => void;
  revealed: (count: number) => void;
};

export async function open(session: Session) {
  if (session.mode === "manual") return openPanel(session);
  if (!navigator.locks?.request || session.signal.aborted) return false;
  // Keep competing renderers out of the entire request, including the interval
  // before another tab observes localStorage writes. Do not queue a second attempt.
  // Manual access and privacy controls still use only the short record lock.
  return navigator.locks.request(
    stateKey(session.latest().brand) + ":auto",
    { mode: "exclusive", ifAvailable: true },
    (lock) => (lock && !session.signal.aborted ? openPanel(session) : false),
  );
}

async function openPanel({
  container,
  signal,
  mode,
  latest,
  waitForActive,
  memory,
  remember,
  close,
  revealed,
}: Session) {
  const props = latest();
  const { brand, intent, currentId } = props;
  const store = createPresentationStore(brand);
  const automatic = mode === "auto";
  const permitted = () =>
    !signal.aborted &&
    container.isConnected &&
    document.visibilityState === "visible" &&
    container.dataset.navigating !== "true" &&
    latest().eligible &&
    latest().canShow() &&
    latest().autoEnabled &&
    latest().authorized;
  let saved = memory;
  let persistent = props.authorized;
  const id = crypto.randomUUID();

  if (automatic) {
    if (!permitted() || !(await store.reserve(id, intent.version, props.intentAt))) return false;
  } else if (persistent) {
    try {
      saved = await store.saved();
    } catch {
      persistent = false;
    }
  }
  const selectionId = saved?.id && !automatic ? saved.id : id;
  let shown = false;
  let acted = false;
  const track = (event: Parameters<RecommendationProps["track"]>[0], propertyId?: string) => {
    try {
      props.track(event, mode, selectionId, propertyId);
    } catch {
      // Optional metrics may never affect the lock, navigation or contact.
    }
  };

  try {
    if (signal.aborted || (automatic && !permitted())) return false;
    const view = createPanel(props, signal, mode, {
      dismiss() {
        if (shown && !acted) track("dismiss");
        close(container.contains(document.activeElement));
      },
      action(event, propertyId) {
        acted = true;
        track(event, propertyId);
      },
      async clear() {
        acted = true;
        remember();
        if (latest().authorized) await store.clear();
        close(true);
        latest().clearIntent();
      },
      async authorize(allow) {
        if (!allow) {
          remember();
          // Remove saved filters before revoking access, retaining only the cooldown.
          if (latest().authorized) await store.clear().catch(() => {});
        }
        return latest().setAuthorized(allow);
      },
    });
    if (!automatic) {
      container.append(view.panel);
      revealed(0);
      track("open");
      if (intent.filters.q || intent.filters.referencia) {
        view.empty(false);
        return true;
      }
    }

    const existing = !automatic && saved;
    const response = await props
      .request(
        existing
          ? {
              mode,
              currentId,
              savedIds: existing.ids,
              profile: existing.profile,
              intent: { version: existing.version, filters: {}, signals: [] },
            }
          : { mode, currentId, intent },
        signal,
      )
      .catch(() => null);
    if (signal.aborted || (automatic && response?.autoEnabled !== true)) return false;
    const profile = recommendationProfileSchema.safeParse(
      existing ? existing.profile : response?.profile,
    );
    const results = publicPropertySchema.array().max(3).safeParse(response?.items);
    if (!profile.success || !results.success || !results.data.length) {
      if (!automatic) view.empty(!!existing, !results.success);
      return !automatic;
    }
    const eligibleItems = eligible(results.data, profile.data, currentId).filter((item) =>
      contact(item, props),
    );
    const items = existing
      ? existing.ids.flatMap((id) => eligibleItems.filter((item) => item.id === id))
      : eligibleItems;
    if (!items.length) {
      if (!automatic) view.empty(!!existing);
      return !automatic;
    }
    const list: Selection = existing || {
      id,
      version: intent.version,
      ids: items.map((item) => item.id),
      profile: profile.data,
      savedAt: Date.now(),
    };

    if (automatic) {
      if (!permitted()) await waitForActive();
      if (!permitted()) return false;
      shown = await store.present(
        list,
        () => {
          if (!permitted()) return false;
          view.cards(items, profile.data);
          container.append(view.panel);
          const rect = view.panel.getBoundingClientRect();
          const styles = getComputedStyle(view.panel);
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            rect.top >= 0 &&
            rect.bottom <= window.innerHeight + 1 &&
            styles.visibility === "visible" &&
            Number(styles.opacity) > 0
          );
        },
        () => view.panel.remove(),
      );
      if (!shown || signal.aborted) return false;
      revealed(items.length);
    } else {
      if (persistent && !existing && latest().authorized) {
        const accepted = await store.remember(list).catch(() => true);
        if (signal.aborted || !accepted) return false;
      }
      view.cards(items, profile.data);
      shown = true;
    }
    remember(list);
    track("shown");
    return true;
  } finally {
    if (automatic && !shown) await store.release(id).catch(() => {});
  }
}
