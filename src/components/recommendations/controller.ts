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
  replacing?: string;
  refresh: (id: string) => void;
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
  replacing,
  refresh,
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
  if (replacing) {
    if (saved?.id !== replacing) return false;
    saved = undefined;
  }
  const selectionId = id;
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
    const pilotSlot = automatic ? await store.pilotSlot(id) : undefined;
    if (automatic && (pilotSlot == null || !permitted())) return false;
    const freshProps = { ...props };
    const view = createPanel(freshProps, signal, mode, {
      refresh:
        !automatic && saved && saved.version !== intent.version && props.hasContext
          ? () => {
              acted = true;
              refresh(saved!.id);
            }
          : undefined,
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
      if (!saved && !props.hasContext) {
        track("insufficient");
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
          : { mode, currentId, intent, pilotSlot },
        signal,
      )
      .catch(() => null);
    if (signal.aborted || (automatic && response?.autoEnabled !== true)) return false;
    if (response?.health === "insufficient") track("insufficient");
    else if (response?.health) {
      track("eligible");
      if (
        response.health !== "saved" &&
        ["inventory", "model", "deterministic", "fallback"].includes(response.health)
      )
        track(response.health);
    }
    freshProps.whatsapp = response?.whatsapp ?? "";
    const profile = recommendationProfileSchema.safeParse(
      existing ? existing.profile : response?.profile,
    );
    const results = publicPropertySchema.array().max(3).safeParse(response?.items);
    if (!profile.success || !results.success || !results.data.length) {
      if (!automatic) view.empty(!!existing, !results.success);
      return !automatic;
    }
    const eligibleItems = eligible(results.data, profile.data, currentId).filter((item) =>
      contact(item, freshProps),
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
      // Count either arm only with a revalidated shortlist and an active page.
      const percent = response?.exposure;
      if (percent == null || !Number.isInteger(percent) || percent < 1 || percent > 100)
        return false;
      if (pilotSlot == null || pilotSlot >= percent) {
        if (await store.holdOut(id, permitted)) track("control");
        return false;
      }
      shown = await store.present(
        list,
        () => {
          if (!permitted()) return false;
          view.cards(items, profile.data, response?.reasons);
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
        const accepted = await store.remember(list, replacing).catch(() => !replacing);
        if (signal.aborted || !accepted) return false;
      }
      view.cards(items, profile.data, response?.reasons);
      shown =
        document.visibilityState === "visible" &&
        view.panel.isConnected &&
        view.panel.offsetHeight > 0;
    }
    remember(list);
    if (shown) track("shown");
    return true;
  } finally {
    if (automatic && !shown) await store.release(id).catch(() => {});
  }
}
