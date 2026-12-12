// The basic public search is a real GET. Load Start when a feature needs the
// router. The authenticated app and dev/HMR continue to use normal hydration.
const load = () => import("./hydrate").then(({ hydrate }) => hydrate);
const shell = document.querySelector<HTMLElement>("[data-site-shell]");
if (import.meta.env.PROD && document.documentElement.hasAttribute("data-public-site") && shell) {
  void import("./lib/cordial-site/interactive").then(
    ({ start }) => start(shell, load),
    () => load().then((hydrate) => hydrate()),
  );
} else {
  void load().then((hydrate) => hydrate());
}
