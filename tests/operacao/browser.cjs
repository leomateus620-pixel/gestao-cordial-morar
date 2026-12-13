const { chromium, webkit } = require(process.env.CRM_PLAYWRIGHT_MODULE || "playwright");
const path = require("node:path"),
  fs = require("node:fs");
const root = process.env.OP_PREVIEW || "http://127.0.0.1:5183/tests/operacao/preview.html";
const output = process.env.OP_EVIDENCE || "/tmp/cordial-qa";
const sizes = [
  [1440, 900],
  [1363, 936],
  [1363, 936, true],
  [1280, 800],
  [820, 1080],
  [390, 844],
  [360, 800],
];
const browser = () =>
  process.env.OP_ENGINE === "webkit"
    ? webkit.launch()
    : chromium.launch({ executablePath: process.env.OP_CHROMIUM });
async function open(b, width = 1363, height = 936, closed = false, opts = {}) {
  const context = await b.newContext({
    viewport: { width, height },
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "reduce",
    hasTouch: width < 1000,
    ...opts,
  });
  await context.route("**/*", (r) =>
    new URL(r.request().url()).origin === new URL(root).origin ? r.continue() : r.abort(),
  );
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date("2026-12-12T22:40:00-03:00"));
  page.setDefaultTimeout(6500);
  page.on("pageerror", (err) => console.error(err.message));
  await page.addInitScript((closed) => {
    if (location.protocol !== "http:") return;
    localStorage.setItem("gc.sidebar.collapsed.v1", closed ? "collapsed" : "expanded");
    window.shifts = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.shifts += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  }, closed);
  return page;
}
const paths = {
  crm: "atendimentos?modo=funil",
  combined: "marketing?agency=cordial&competence=2026-12",
  morar: "marketing?agency=morar&area=campaigns&platform=meta&competence=2026-12",
  gap: "marketing?agency=cordial&platform=meta&since=2026-11-01&until=2026-12-12",
};
async function go(p, key, opts = "scenario=audit") {
  await p.goto(root + "?" + opts + "#/" + (paths[key] || key), {
    waitUntil: "domcontentloaded",
    timeout: 30000,
  });
  await p.locator("main").waitFor({ timeout: 15000 });
  await p.evaluate(() => document.fonts.ready);
}
async function metrics(p) {
  return p.evaluate(() => ({
    width: innerWidth,
    overflow: document.documentElement.scrollWidth - innerWidth,
    queries: window.metrics.requests,
    lists: window.metrics.crm.lists,
    cls: window.shifts,
    ms: Math.round(performance.now()),
    elements: document.querySelectorAll("main *").length,
  }));
}
async function shots() {
  const b = await browser();
  const results = [];
  try {
    for (const [w, h, closed] of sizes) {
      if (process.env.OP_WIDTH && +process.env.OP_WIDTH !== w) continue;
      const dir = path.join(output, process.argv[2] || "antes", w + (closed ? "-recolhida" : ""));
      fs.mkdirSync(dir, { recursive: true });
      const p = await open(b, w, h, closed);
      const capture = async (name) => {
        await p.evaluate(() => document.fonts.ready);
        await p.waitForTimeout(350);
        const data = await metrics(p);
        const row = { name, closed: !!closed, ...data };
        results.push(row);
        await p.screenshot({ path: path.join(dir, name + ".png"), animations: "disabled" });
        console.log(JSON.stringify(row));
      };
      await go(p, "crm");
      await p.getByRole("tab", { name: /Vendas.*368/ }).waitFor();
      await capture("01-funil");
      await go(p, "combined");
      await p.getByText("Evolução dos resultados", { exact: true }).first().waitFor();
      await capture("02-cordial");
      await go(p, "morar");
      await p
        .getByText(/Casas na região central/)
        .filter({ visible: true })
        .first()
        .waitFor();
      await capture("03-morar");
      const create = p
        .getByRole("button", { name: /Criar (campanha|anúncio)/ })
        .filter({ visible: true })
        .first();
      await create.click();
      const dialog = p.getByRole("dialog").last();
      await dialog.waitFor();
      for (const [j, step] of ["conta", "publico", "orcamento", "criativo", "revisao"].entries()) {
        if (j)
          await dialog
            .getByRole("button", { name: /Continuar|Próxim[ao]|Avançar/ })
            .last()
            .click();
        await capture("0" + (j + 4) + "-" + step);
      }
      await p.keyboard.press("Escape");
      await go(p, "gap");
      await p.getByText("Evolução dos resultados", { exact: true }).first().waitFor();
      await capture("09-meta");
      await p.context().close();
    }
    fs.writeFileSync(
      path.join(output, process.argv[2] || "antes", "resultados.json"),
      JSON.stringify(results, null, 2),
    );
  } finally {
    await b.close();
  }
}
module.exports = { browser, open, go, root, metrics, sizes, output };
if (require.main === module)
  shots().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
