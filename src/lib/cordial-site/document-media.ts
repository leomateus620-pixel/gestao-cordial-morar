// Both parser-complete and streamed cards use the same server supplied
// derivatives. The browser picks one size, and only near the viewport.
export function connectPhotos(shell: HTMLElement, signal: AbortSignal) {
  const cleanup: (() => void)[] = [];
  function watch(img: HTMLImageElement) {
    const loaded = () => {
      img.classList.replace("is-photo-loading", "is-photo-ready");
    };
    const broken = () => {
      if (!img.isConnected) return;
      const label = document.createElement("span");
      label.className = "cs-photo-fallback";
      label.textContent = "Foto temporariamente indisponível";
      img.replaceWith(label);
      cleanup.push(() => label.replaceWith(img));
    };
    img.addEventListener("load", loaded, { signal });
    img.addEventListener("error", broken, { signal, once: true });
    cleanup.push(() => img.classList.replace("is-photo-ready", "is-photo-loading"));
    if (img.complete && img.currentSrc) {
      if (img.naturalWidth) loaded();
      else broken();
    }
  }
  function show(target: Element) {
    const node = target.querySelector<HTMLElement>("noscript[data-lazy-photo]");
    if (!node?.dataset.lazyPhoto || node.previousElementSibling?.matches("img")) return;
    const data = JSON.parse(node.dataset.lazyPhoto);
    const img = new Image(data.width, data.height);
    img.decoding = "async";
    img.fetchPriority = "low";
    img.alt = data.alt;
    img.sizes = data.sizes;
    img.srcset = data.srcSet;
    img.src = data.src;
    node.before(img);
    cleanup.push(() => img.remove());
    watch(img);
  }
  const observer =
    typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver(
          (entries) => {
            for (const entry of entries)
              if (entry.isIntersecting) {
                observer?.unobserve(entry.target);
                show(entry.target);
              }
          },
          { rootMargin: "100px 0px" },
        );
  const start = () => {
    shell.querySelectorAll<HTMLImageElement>("img.is-photo-loading").forEach(watch);
    shell.querySelectorAll("noscript[data-lazy-photo]").forEach((node) => {
      const target = node.parentElement;
      if (target) {
        if (observer) observer.observe(target);
        else show(target);
      }
    });
  };
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", start, { signal, once: true });
  else start();
  signal.addEventListener("abort", () => {
    observer?.disconnect();
    for (const dispose of cleanup.reverse()) dispose();
  });
}
