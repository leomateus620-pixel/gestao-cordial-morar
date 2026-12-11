import { useEffect, useState, type RefObject } from "react";
import { canSpeculatePhotos } from "@/lib/cordial-site/card-photo-preload";

export const FEATURED_PHOTO_INTERVAL = 6_500;

/** Only visible featured cards advance. Manual requests own the gallery while in progress. */
export function useFeaturedAutoplay(
  root: RefObject<HTMLElement | null>,
  ready: boolean,
  slot: number,
  advance: (delta: number, stillPlaying: () => boolean) => Promise<void>,
) {
  const [paused, setPaused] = useState(false);
  const [available, setAvailable] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const element = root.current;
    if (!ready || !element || typeof IntersectionObserver === "undefined") return;
    const preference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: EventTarget }).connection;
    let visible = false;
    let hovered = element.matches(":hover");
    let focused = element.contains(document.activeElement);
    let touching = false;
    let advancing = false;
    let disposed = false;
    let timer: number | undefined;
    const eligible = () => !preference?.matches && canSpeculatePhotos();
    const stillPlaying = () =>
      !disposed && !paused && visible && !hovered && !focused && !touching && eligible();

    const schedule = () => {
      if (disposed) return;
      window.clearTimeout(timer);
      const running = stillPlaying();
      setAvailable(eligible());
      setPlaying(running);
      if (!running || advancing) return;
      timer = window.setTimeout(
        async () => {
          if (!stillPlaying()) return;
          advancing = true;
          try {
            await advance(1, stillPlaying);
          } finally {
            advancing = false;
            schedule();
          }
        },
        FEATURED_PHOTO_INTERVAL + slot * 750,
      );
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = Boolean(entry?.isIntersecting && entry.intersectionRatio >= 0.55);
        schedule();
      },
      { threshold: [0, 0.55] },
    );
    observer.observe(element);

    const onEnter = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      hovered = true;
      schedule();
    };
    const onLeave = () => {
      hovered = touching = false;
      schedule();
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      touching = true;
      schedule();
    };
    const onUp = () => {
      touching = false;
      schedule();
    };
    const onFocus = () => {
      focused = true;
      schedule();
    };
    const onBlur = (event: FocusEvent) => {
      focused = event.relatedTarget instanceof Node && element.contains(event.relatedTarget);
      schedule();
    };
    const listeners = [
      ["pointerenter", onEnter],
      ["pointerleave", onLeave],
      ["pointerdown", onDown],
      ["pointerup", onUp],
      ["pointercancel", onUp],
      ["focusin", onFocus],
      ["focusout", onBlur],
    ] as const;
    listeners.forEach(([type, handler]) =>
      element.addEventListener(type, handler as EventListener),
    );
    preference?.addEventListener?.("change", schedule);
    connection?.addEventListener?.("change", schedule);
    document.addEventListener("visibilitychange", schedule);
    schedule();
    return () => {
      disposed = true;
      observer.disconnect();
      window.clearTimeout(timer);
      listeners.forEach(([type, handler]) =>
        element.removeEventListener(type, handler as EventListener),
      );
      preference?.removeEventListener?.("change", schedule);
      connection?.removeEventListener?.("change", schedule);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [root, ready, slot, advance, paused]);

  return {
    available: ready && available,
    playing: ready && playing,
    paused,
    toggle: () => setPaused((value) => !value),
  };
}
