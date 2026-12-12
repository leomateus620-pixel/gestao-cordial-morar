// Arguments are local ports for the e244d54 baseline and the candidate, in order.
const assert = require("node:assert/strict");
const { chromium } = require(process.env.SITE_AUDIENCE_PLAYWRIGHT_PACKAGE || "playwright");
const routes = require("../../docs/jornadas-publicas/rotas.json");
const openMobilePage = require("./public-network.cjs");
const ports = process.argv.slice(2).map(Number);
assert.ok(
  ports.length === 2 &&
    ports[0] !== ports[1] &&
    ports.every((x) => Number.isInteger(x) && x >= 1 && x <= 65535),
);
(async () => {
  const b = await chromium.launch({ channel: process.env.AUDIENCE_CHROME_CHANNEL || "chrome" });
  const tasks = [];
  for (let i = 1; i <= 3; i++)
    for (const net of ["3G", "4G"])
      for (const brand of ["cordial", "morar"])
        for (const port of ports) tasks.push({ i, net, brand, port });
  async function run() {
    while (tasks.length) {
      const { i, net, brand, port } = tasks.shift();
      const { ctx, p } = await openMobilePage(b, net);
      p.setDefaultTimeout(24000);
      const candidate = port === ports[1];
      const info = { i, net, brand, scenario: candidate ? "candidata" : "main" };
      try {
        const ref = brand === "cordial" ? "1459" : "3455";
        const path = "http://" + brand + ".localhost:" + port;
        await p.goto(path + "/", { waitUntil: "domcontentloaded" });
        const purpose = p
          .locator("main form button,main form .hs-purpose label")
          .filter({ hasText: /alugar/i })
          .first();
        await purpose.waitFor();
        await p.waitForFunction(
          () =>
            performance.getEntriesByName("site:controls").length ||
            Object.keys(document.querySelector("main form input[name=referencia]") || {}).some(
              (k) => k.startsWith("__reactProps"),
            ),
        );
        await p.waitForTimeout(150);
        const act = candidate
          ? !(await purpose.locator("input").isChecked())
          : (await purpose.getAttribute("aria-pressed")) !== "true";
        if (act) await purpose.click();
        const input = p.locator("main form input[name=referencia]").first();
        await input.fill(ref);
        const apply = p.locator("main form button[type=submit]").first();
        await apply.scrollIntoViewIfNeeded();
        let start = Date.now();
        await apply.click();
        const card = p.locator(".cs-property-card").filter({ hasText: ref }).first();
        await card.waitFor();
        const a = card.locator(".cs-card-photo a").first();
        await a.scrollIntoViewIfNeeded();
        info.results = Date.now() - start;
        info.actions = (act ? 1 : 0) + 3;
        info.first = await p.locator(".cs-property-card").count();
        const url = p.url();
        start = Date.now();
        await a.click();
        await p.locator(".cs-detail-page h1:visible").first().waitFor();
        await p
          .locator(".cs-detail-page strong:visible")
          .filter({ hasText: /1\.600/ })
          .first()
          .waitFor();
        info.detail = Date.now() - start;
        info.path = new URL(p.url()).pathname === routes[brand].locacao;
        if (brand === "cordial") {
          const visit = p
            .getByRole("button", {
              name: !candidate ? "Prefiro enviar uma mensagem" : "Solicitar visita",
              exact: true,
            })
            .first();
          start = Date.now();
          await visit.click();
          await p.locator(".cs-contact-form input[autocomplete=name]:enabled").first().waitFor();
          info.form = Date.now() - start;
          await p.keyboard.press("Escape");
        } else {
          info.whatsapp = await p
            .locator('main a[href*="wa.me"]')
            .filter({ hasText: /Solicitar visita|Conversar pelo WhatsApp/i })
            .first()
            .count();
        }
        await p.goBack({ waitUntil: "commit" });
        await card.waitFor();
        info.back = p.url() === url;
        assert.equal(info.first, 1);
        assert.ok(info.path && info.back);
        if (brand === "morar") assert.equal(info.whatsapp, 1);
        console.log(JSON.stringify(info));
      } catch (error) {
        console.error(info, error.message);
        process.exitCode = 1;
      } finally {
        await ctx.close();
      }
    }
  }
  try {
    await Promise.all([run(), run()]);
  } finally {
    await b.close();
  }
})();
