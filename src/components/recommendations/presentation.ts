import { z } from "zod";
import type { SiteBrand } from "@/lib/cordial-site/brand";
import {
  recommendationProfileSchema,
  type RecommendationProfile,
} from "@/lib/cordial-site/recommendations";

// A list can also be created manually. Its expiry never starts or renews the cooldown.
const day = 86_400_000;
export const cooldown = 30 * day;
const listLifetime = 30 * day;
export const reservationLifetime = 15_000;
const uuid = z.string().uuid();
const time = z.number().int().nonnegative();
const selection = z.strictObject({
  id: uuid,
  version: uuid,
  savedAt: time,
  ids: z
    .array(uuid)
    .min(1)
    .max(3)
    .refine((ids) => new Set(ids).size === ids.length),
  profile: recommendationProfileSchema,
});
const record = z.strictObject({
  shown: z.strictObject({ at: time, version: uuid }).optional(),
  controlUntil: time.optional(),
  pilot: z.strictObject({ slot: z.int().min(0).max(99), until: time }).optional(),
  reservation: z.strictObject({ id: uuid, until: time }).optional(),
  list: selection.optional(),
});
export type Selection = Omit<z.output<typeof selection>, "profile"> & {
  profile: RecommendationProfile;
};
type RecordState = z.output<typeof record>;
type Backend = {
  storage: Pick<Storage, "getItem" | "setItem">;
  locks: Pick<LockManager, "request">;
  now: () => number;
};

export const stateKey = (brand: SiteBrand) => `${brand}:recommendations:state:v1`;

export function createPresentationStore(
  brand: SiteBrand,
  backend: () => Backend = () => ({ storage: localStorage, locks: navigator.locks, now: Date.now }),
) {
  const key = stateKey(brand);

  // Only an exclusive lock owner may change the single record. Recheck permission
  // *inside* the lock, including when an opt-out happened while waiting for it.
  async function exclusive<T>(
    fn: (current: RecordState, now: number, write: (next: RecordState) => void) => T,
  ) {
    const { storage, locks, now } = backend();
    return locks.request(key, { mode: "exclusive" }, () => {
      if (storage.getItem(`${brand}:recommendations:preference:v1`) !== "granted") {
        throw new Error("Personalização indisponível.");
      }
      const raw = storage.getItem(key);
      const current = record.parse(raw === null ? {} : JSON.parse(raw));
      const at = now();
      const write = (next: RecordState) => {
        const value = JSON.stringify(record.parse(next));
        storage.setItem(key, value);
        if (storage.getItem(key) !== value) throw new Error("Falha ao salvar recomendações.");
      };
      if (current.list && at >= current.list.savedAt + listLifetime) {
        delete current.list;
        write(current);
      }
      return fn(current, at, write);
    });
  }

  function blocked(current: RecordState, now: number, version: string) {
    return (
      current.shown?.version === version || (current.shown && now < current.shown.at + cooldown)
    );
  }

  return {
    saved: () => exclusive(({ list }) => list),
    reserve: (id: string, version: string, intentAt?: number) =>
      exclusive((state, now, write) => {
        // A search still in the visit cache from just before expiry is not new evidence.
        if (
          blocked(state, now, version) ||
          (state.controlUntil && now < state.controlUntil) ||
          (state.shown && (intentAt ?? now) < state.shown.at + cooldown) ||
          (state.reservation && now < state.reservation.until)
        )
          return false;
        write({ ...state, reservation: { id, until: now + reservationLifetime } });
        return true;
      }),
    // One anonymous draw per brand/browser. A fresh tab, failed request or new
    // search must not turn repeated control opportunities into extra chances.
    pilotSlot: (id: string) =>
      exclusive((state, now, write) => {
        if (state.reservation?.id !== id || now >= state.reservation.until) return;
        if (state.pilot && state.pilot.until > now) return state.pilot.slot;
        const pilot = { slot: Math.floor(Math.random() * 100), until: now + cooldown };
        write({ ...state, pilot });
        return pilot.slot;
      }),
    // A control opportunity never consumes an impression.
    holdOut: (id: string, permitted: () => boolean) =>
      exclusive((state, now, write) => {
        if (state.reservation?.id !== id || now >= state.reservation.until || !permitted())
          return false;
        write({
          shown: state.shown,
          list: state.list,
          pilot: state.pilot,
          controlUntil: now + 30 * 60_000,
        });
        return true;
      }),
    release: (id: string) =>
      exclusive(({ reservation, ...state }, _, write) => {
        if (reservation?.id === id) write(state);
      }),
    present: (list: Selection, reveal: () => boolean, rollback: () => void) =>
      exclusive((state, now, write) => {
        if (
          state.reservation?.id !== list.id ||
          now >= state.reservation.until ||
          blocked(state, now, list.version)
        )
          return false;
        // No await, timer or framework render between insertion, visibility check and
        // the durable write. On failure remove the panel before the browser can paint.
        try {
          if (!reveal()) {
            rollback();
            return false;
          }
          write({ list: selection.parse(list), shown: { at: now, version: list.version } });
          return true;
        } catch (error) {
          rollback();
          throw error;
        }
      }),
    remember: (list: Selection, replacing?: string) =>
      exclusive((state, _, write) => {
        // A slower manual response must not replace another tab's winning list.
        if (replacing ? state.list?.id !== replacing : state.list != null)
          return state.list?.id === list.id;
        write({
          shown: state.shown,
          controlUntil: state.controlUntil,
          pilot: state.pilot,
          list: selection.parse(list),
        });
        return true;
      }),
    clear: () => exclusive(({ shown }, _, write) => write({ shown })),
  };
}
