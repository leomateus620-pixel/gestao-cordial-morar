import { useEffect } from "react";

/** Mobile reserves a separate row for quick navigation so no card or input is covered.
 * Desktop still uses the native page scroller. */
export function operationalScroller(): Window | HTMLElement {
  if (window.matchMedia("(max-width: 1023px)").matches) {
    const surface = document.querySelector<HTMLElement>(".op-shell .app-shell-content");
    if (surface) return surface;
  }
  return window;
}
export function operationalScrollY() {
  const scroller = operationalScroller();
  return "scrollY" in scroller ? scroller.scrollY : scroller.scrollTop;
}

/** Follow the visible area above mobile keyboards, including Radix portals. */
export function useOperationalViewport(enabled: boolean) {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!enabled || !viewport) return;
    const root = document.documentElement;
    let frame = 0;
    const resize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        root.style.setProperty("--op-visible", viewport.height + "px");
        root.style.setProperty("--op-top", viewport.offsetTop + "px");
        const field = document.activeElement;
        root.toggleAttribute(
          "data-op-keyboard",
          Boolean(
            field?.matches("input,textarea,select,[contenteditable=true]") &&
            viewport.scale === 1 &&
            innerHeight - viewport.height > 100,
          ),
        );
        if (
          field instanceof HTMLElement &&
          field.matches("input,textarea,select") &&
          field.closest(".op-surface,.attendance-workspace,.marketing-workspace")
        ) {
          const bounds = field.getBoundingClientRect();
          if (
            bounds.bottom > viewport.height + viewport.offsetTop - 72 ||
            bounds.top < viewport.offsetTop
          )
            field.scrollIntoView({ block: "center", behavior: "instant" });
        }
      });
    };
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
      root.style.removeProperty("--op-visible");
      root.style.removeProperty("--op-top");
      root.removeAttribute("data-op-keyboard");
    };
  }, [enabled]);
}
