import { useLayoutEffect, useRef } from "react";

/** One moving surface. Buttons, figures and keyboard focus stay on their own layer. */
export function SelectionIndicator({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const initialized = useRef(false);
  useLayoutEffect(() => {
    const marker = ref.current;
    const group = marker?.parentElement;
    const target = group?.querySelector<HTMLElement>(
      ":scope > [aria-selected=true], :scope > [aria-current=page], :scope > [aria-pressed=true]",
    );
    if (!marker || !group || !target) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    function place(animate: boolean) {
      if (!marker || !target || !group || !target.offsetWidth) return;
      const from = marker.getBoundingClientRect();
      marker.getAnimations?.().forEach((animation) => animation.cancel());
      const x = target.offsetLeft,
        y = target.offsetTop;
      Object.assign(marker.style, {
        width: target.offsetWidth + "px",
        height: target.offsetHeight + "px",
        left: x + "px",
        top: y + "px",
      });
      if (animate && initialized.current && !reduce.matches && from.width && marker.animate) {
        const to = marker.getBoundingClientRect();
        marker.animate(
          [
            {
              transform:
                "translate(" +
                (from.left - to.left) +
                "px," +
                (from.top - to.top) +
                "px) scaleX(" +
                from.width / to.width +
                ")",
            },
            { transform: "none" },
          ],
          { duration: 220, easing: "cubic-bezier(.18,.8,.25,1)" },
        );
      }
      initialized.current = true;
      if (x < group.scrollLeft || x + target.offsetWidth > group.scrollLeft + group.clientWidth)
        group.scrollTo({
          left: x - (group.clientWidth - target.offsetWidth) / 2,
          behavior: reduce.matches ? "instant" : "smooth",
        });
    }
    place(true);
    // Observe the siblings too. Their labels may grow when counts arrive or fonts settle.
    let first = true;
    const observer = new ResizeObserver(() => {
      if (!first) place(false);
      first = false;
    });
    for (const el of [group, ...group.children]) if (el !== marker) observer.observe(el);
    return () => observer.disconnect();
  }, [value]);
  return <span aria-hidden="true" className="op-indicator" ref={ref} />;
}
