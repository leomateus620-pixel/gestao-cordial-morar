// Local preview only. Use compressed assets, a read-only API replica and the frozen inventory.
// A fresh browser context per cold run retains its HTTP cache only for the warm repeat.
const { chromium } = require(process.env.SITE_AUDIENCE_PLAYWRIGHT_PACKAGE || "playwright");
const openMobilePage = require("./public-network.cjs");
const routes = require("../../docs/jornadas-publicas/rotas.json");
const port = Number(process.argv[2]),
  filter = process.argv[3];
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("Informe a porta da prévia local");
const catalog = [150, 770, 50],
  detail = [150, 620, 46];
const budget = {
  home: [150, 600, 44],
  comprar: catalog,
  alugar: catalog,
  busca: catalog,
  locacao: detail,
  venda: detail,
  selecao: [150, 520, 36],
};
(async () => {
  const browser = await chromium.launch({
    channel: process.env.AUDIENCE_CHROME_CHANNEL || "chrome",
    args: ["--disable-background-networking"],
  });
  const tasks = [];
  for (let n = 1; n <= 3; n++)
    for (const net of ["3G", "4G"])
      for (const [brand, paths] of Object.entries(routes))
        for (const [name, path] of Object.entries(paths)) {
          if (n > 1 && !["home", "comprar", "alugar", "locacao", "venda"].includes(name)) continue;
          if (!path.startsWith("/") || path.startsWith("//")) throw new Error("Caminho inválido");
          if (filter && name !== filter) continue;
          tasks.push({ brand, name, path, n, net });
        }
  const run = async () => {
    while (tasks.length) {
      const { brand, name, path, n, net } = tasks.shift();
      const { ctx, p } = await openMobilePage(browser, net);
      await p.addInitScript(() => {
        const m = (window.__routeMetrics = { cls: 0, lcp: 0, long: 0, blocking: 0, ready: 0 });
        for (const type of ["largest-contentful-paint", "layout-shift", "longtask"])
          new PerformanceObserver((l) => {
            for (const x of l.getEntries()) {
              if (type === "largest-contentful-paint") {
                m.lcp = Math.round(x.startTime);
                m.lcpUrl = x.url;
              }
              if (type === "layout-shift" && !x.hadRecentInput) m.cls += x.value;
              if (type === "longtask") {
                m.long++;
                m.blocking += Math.round(x.duration - 50);
              }
            }
          }).observe({ type, buffered: true });
        const tick = () => {
          const el = document.querySelector(
            ".hs-form button[type=submit],.cs-property-card h3 a,.cs-detail-page h1,.cs-contact-form,main a,main button,header a",
          );
          const form = document.querySelector(".hs-form");
          if (
            el &&
            (form?.getAttribute("method") === "get" ||
              (performance.getEntriesByName("site:controls").length &&
                !document.querySelector(".cs-contact-form fieldset:disabled")) ||
              Object.keys(el).some((k) => k.startsWith("__reactProps")))
          ) {
            m.ready = Math.round(performance.now());
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      try {
        for (const warm of n === 1 ? [false, true] : [false]) {
          const url = "http://" + brand + ".localhost:" + port + path;
          const response = await p.goto(url, { waitUntil: "domcontentloaded", timeout: 65000 });
          await p
            .waitForFunction(() => window.__routeMetrics.ready > 0, null, { timeout: 18000 })
            .catch(() => {});
          await p.waitForLoadState("load", { timeout: 10000 }).catch(() => {});
          await p.waitForFunction(
            () =>
              !document.documentElement.hasAttribute("data-public-site") ||
              performance.getEntriesByName("site:controls").length > 0,
            null,
            { timeout: 18000 },
          );
          await p.waitForTimeout(1000);
          const result = await p.evaluate(() => {
            const nav = performance.getEntriesByType("navigation")[0],
              resources = performance
                .getEntriesByType("resource")
                .filter((x) => x.transferSize > 0);
            const bytes = (arr) => arr.reduce((n, x) => n + x.encodedBodySize, 0);
            const kb = (arr) => Math.round(bytes(arr) / 1024);
            const scripts = resources.filter((x) => /\.js(\?|$)/.test(x.name));
            const { lcpUrl, ...metrics } = window.__routeMetrics;
            return {
              ...metrics,
              cls: +metrics.cls.toFixed(3),
              ttfb: Math.round(nav.responseStart),
              kb: kb([nav, ...resources]),
              js: kb(scripts),
              jsBytes: bytes(scripts),
              css: kb(resources.filter((x) => x.name.includes(".css"))),
              lcpKb: kb(resources.filter((x) => x.name === lcpUrl)),
              count: resources.length + 1,
            };
          });

          const row = { brand, name, net, n, warm, status: response.status(), ...result };
          console.log(JSON.stringify(row));
          const [js, kb, count] = budget[name] ?? [150, 520, 32];
          if (
            row.status !== 200 ||
            !row.ready ||
            !row.lcp ||
            !row.kb ||
            (!warm &&
              (row.js === 0 ||
                row.jsBytes > js * 1024 ||
                row.kb > kb ||
                row.count > count ||
                row.css > 26 ||
                row.lcpKb > 120))
          ) {
            console.error("Fora do orçamento ou leitura incompleta", brand, name, net, n);
            process.exitCode = 1;
          }
        }
      } catch (error) {
        console.error(brand, name, error.message);
        process.exitCode = 1;
      } finally {
        await ctx.close();
      }
    }
  };
  try {
    if (!tasks.length) throw new Error("Nenhuma rota selecionada");
    await Promise.all([run(), run()]);
  } finally {
    await browser.close();
  }
})();
