import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { PublicMedia } from "@/lib/cordial-site/contract";
import { canSpeculatePhotos } from "@/lib/cordial-site/card-photo-preload";
import { PropertyImage } from "./PropertyCard";

type Frame = { media: PublicMedia | null; sizes: string };
const identity = ({ media, sizes }: Frame) =>
  `${media?.id}:${media?.version}:${media?.enhancement ?? ""}:${sizes}`;

function fitInCard(media: PublicMedia | null, cardRatio: number) {
  if (!media?.width || !media.height) return false;
  const relative = media.width / media.height / cardRatio;
  return relative < 0.68 || relative > 1.85;
}

/** Motion is local to the card. The fitted photo can move only into its existing letterbox. */
function useFeaturedMotion(media: PublicMedia | null) {
  const ref = useRef<HTMLSpanElement>(null);
  const [cardRatio, setCardRatio] = useState(1.5);
  useEffect(() => {
    const el = ref.current;
    const card = el?.closest<HTMLElement>(".cs-hx-card-media");
    if (!el || !card) return;
    const measure = () => {
      if (card.clientWidth && card.clientHeight) setCardRatio(card.clientWidth / card.clientHeight);
    };
    measure();
    const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    resize?.observe(card);
    return () => resize?.disconnect();
  }, []);

  const contain = fitInCard(media, cardRatio);
  const photoRatio = media?.width && media.height ? media.width / media.height : cardRatio;
  useEffect(() => {
    const el = ref.current;
    const card = el?.closest<HTMLElement>(".cs-hx-card-media");
    if (
      !el ||
      !card ||
      typeof IntersectionObserver === "undefined" ||
      typeof matchMedia === "undefined"
    )
      return;

    const motion = matchMedia(
      "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
    );
    const connection = (navigator as Navigator & { connection?: EventTarget }).connection;
    let visible = false;
    let frame = 0;
    const clear = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      el.style.removeProperty("--cs-featured-x");
      el.style.removeProperty("--cs-featured-y");
      el.classList.remove("is-moving");
    };
    const enabled = () => visible && motion.matches && canSpeculatePhotos();
    const applyPreference = () => {
      if (!enabled()) clear();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      applyPreference();
    });
    observer.observe(card);
    const track = (event: PointerEvent) => {
      if (!enabled() || event.pointerType !== "mouse") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = 0;
        const { left, top, width, height } = card.getBoundingClientRect();
        if (!enabled() || !width || !height) return;
        const nx = Math.max(-1, Math.min(1, (2 * (event.clientX - left)) / width - 1));
        const ny = Math.max(-1, Math.min(1, (2 * (event.clientY - top)) / height - 1));
        const dx = contain
          ? Math.min(6, Math.max(0, width - photoRatio * height) / 8)
          : Math.min(7, width * 0.016);
        const dy = contain
          ? Math.min(5, Math.max(0, height - width / photoRatio) / 8)
          : Math.min(5, height * 0.016);
        el.classList.add("is-moving");
        el.style.setProperty("--cs-featured-x", `${(nx * dx).toFixed(2)}px`);
        el.style.setProperty("--cs-featured-y", `${(ny * dy).toFixed(2)}px`);
      });
    };
    // Leave the transition active while returning to the center.
    card.addEventListener("pointermove", track, { passive: true });
    card.addEventListener("pointerleave", clear, { passive: true });
    card.addEventListener("pointercancel", clear, { passive: true });
    motion.addEventListener?.("change", applyPreference);
    connection?.addEventListener?.("change", applyPreference);
    document.addEventListener("visibilitychange", applyPreference);
    return () => {
      clear();
      observer.disconnect();
      card.removeEventListener("pointermove", track);
      card.removeEventListener("pointerleave", clear);
      card.removeEventListener("pointercancel", clear);
      motion.removeEventListener?.("change", applyPreference);
      connection?.removeEventListener?.("change", applyPreference);
      document.removeEventListener("visibilitychange", applyPreference);
    };
  }, [contain, photoRatio]);
  return { ref, cardRatio };
}

/** Keep the last successfully loaded layer mounted even during multiple rapid selections. */
export function FeaturedPhoto({
  media,
  sizes,
  alt,
  fetchPriority,
}: Frame & {
  alt: string;
  fetchPriority: "auto" | "low";
}) {
  const next = { media, sizes };
  const [frame, setFrame] = useState<{ current: Frame; previous: Frame | null; ready: boolean }>({
    current: next,
    previous: null,
    ready: false,
  });
  const { ref, cardRatio } = useFeaturedMotion(media);
  const key = identity(next);
  if (identity(frame.current) !== key) {
    const previous = frame.ready ? frame.current : frame.previous;
    const reused = Boolean(previous && identity(previous) === key);
    setFrame({ current: next, previous: reused ? null : previous, ready: reused });
  }
  useEffect(() => {
    if (!frame.ready || !frame.previous) return;
    const timer = window.setTimeout(
      () =>
        setFrame((value) =>
          identity(value.current) === key ? { ...value, previous: null } : value,
        ),
      150,
    );
    return () => window.clearTimeout(timer);
  }, [frame.ready, frame.previous, key]);

  return (
    <span ref={ref} className="cs-featured-photo">
      {[frame.current, ...(frame.previous ? [frame.previous] : [])].map((photo, i) => {
        const contain = fitInCard(photo.media, cardRatio);
        const focus = (value: number) => (contain ? Math.max(15, Math.min(85, value)) : value);
        const focalX = focus((photo.media?.focalX ?? 0.5) * 100);
        const focalY = focus((photo.media?.focalY ?? 0.5) * 100);
        return (
          <span
            key={identity(photo)}
            aria-hidden={i === 1 ? true : undefined}
            className={`cs-featured-photo-layer ${contain ? "is-framed" : ""} ${i === 1 ? `cs-featured-photo-outgoing ${frame.ready ? "is-releasing" : ""}` : ""}`}
            style={{ "--cs-featured-focal": `${focalX}% ${focalY}%` } as CSSProperties}
          >
            <PropertyImage
              media={photo.media}
              sizes={photo.sizes}
              alt={i === 0 ? alt : ""}
              priority={Boolean(frame.previous)}
              fetchPriority={fetchPriority}
              className={i === 0 ? "cs-featured-photo-current" : ""}
              onImageReady={() =>
                setFrame((value) =>
                  identity(value.current) === identity(photo) && !value.ready
                    ? { ...value, ready: true }
                    : value,
                )
              }
            />
          </span>
        );
      })}
    </span>
  );
}
