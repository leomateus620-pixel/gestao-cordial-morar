// Production-mode smoke test. Only same-origin GETs on a local read-only replica.
const assert = require("node:assert/strict");
const { chromium, webkit } = require(process.env.SITE_AUDIENCE_PLAYWRIGHT_PACKAGE || "playwright");
const routes = require("../../docs/jornadas-publicas/rotas.json");
const port = Number(process.argv[2]);
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535, "Informe a porta da prévia local");
const useWebKit = process.argv[3] === "webkit";

async function check(browser, brand, paths) {
  const origin = "http://" + brand + ".localhost:" + port;
  let leads = 0;
  const errors = [];
  async function freshPage() {
    const context = await browser.newContext({
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
      reducedMotion: "reduce",
    });

    await context.route("**/*", (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.pathname.endsWith("/leads")) leads++;
      return request.method() === "GET" &&
        url.origin === origin &&
        !url.pathname.includes("/audience")
        ? route.continue()
        : route.abort();
    });
    const page = await context.newPage();

    page.on("pageerror", (error) => errors.push(error.message));
    return page;
  }
  const page = await freshPage();
  const open = async (name) => {
    const response = await page.goto(origin + paths[name]);
    assert.equal(response.status(), 200);
    await page.waitForFunction(() => performance.getEntriesByName("site:controls").length > 0);
  };
  async function checkSize(label, initial = true) {
    // WebKit's Resource Timing may omit the compressed sizes for cached modules.
    if (useWebKit) return;
    const bytes = await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((entry) => new URL(entry.name).pathname.endsWith(".js"))
        .reduce((n, entry) => n + entry.encodedBodySize, 0),
    );
    console.log(brand, label, bytes, "bytes JS");
    if (initial) assert.ok(bytes > 0 && bytes <= 150 * 1024, label);
  }

  await open("home");
  await checkSize("home");
  if (brand === "morar") {
    const palette = await page.evaluate(() => {
      const form = getComputedStyle(document.querySelector(".ms-search-strip .hs-form"));
      const button = getComputedStyle(document.querySelector(".hs-actions .cs-button"));
      return [form.backgroundColor, button.backgroundColor, button.color];
    });
    assert.deepEqual(palette, ["rgb(52, 58, 65)", "rgb(220, 226, 232)", "rgb(32, 38, 44)"]);
  }
  await page.locator(".hs-form [name=referencia]").fill("01234");
  await page.locator(".ms-more-filters").click();
  await page.locator('[role="dialog"]').first().waitFor();
  await checkSize("acumulado após Mais filtros", false);
  // Let the debounced count settle before leaving the document. WebKit
  // reports a forced navigation in mid-response as a failed access check.
  await page
    .locator('.hs-count[aria-busy="false"],.ms-search-count[aria-busy="false"]')
    .first()
    .waitFor({ state: "attached" });
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("input[name=referencia]").first().inputValue(), "01234");

  await open("alugar");
  const cards = page.locator(".cs-property-card");
  const ids = [];
  for (let i = 0; i < 4; i++) {
    const button = cards.nth(i).locator("[data-favorite-id]");
    ids.push(await button.getAttribute("data-favorite-id"));
    await button.click();
    assert.equal(await button.getAttribute("aria-pressed"), "true");
  }
  if (paths.selecao) await cards.first().locator("[data-selection-id]").click();
  await open("favoritos");
  await cards.nth(3).waitFor();
  await checkSize("favoritos preenchidos");
  const visible = () =>
    cards.locator("h3 a").evaluateAll((links) => links.map((a) => a.pathname.slice(-36)));
  assert.deepEqual(await visible(), ids);
  await cards.first().locator("[data-favorite-id]").click();
  await page.waitForFunction(() => document.querySelectorAll(".cs-property-card").length === 3);
  assert.deepEqual(await visible(), ids.slice(1));
  if (paths.selecao) {
    await open("selecao");
    await cards.first().waitFor();
    await checkSize("seleção preenchida");
    assert.deepEqual(await visible(), ids.slice(0, 1));
  }

  // Delay the optional React module over the native dialog. A visitor can
  // start typing, but neither Enter nor a click may submit a partial request.
  if (brand === "cordial")
    for (const fail of [false, true]) {
      // A second visit in the same WebKit session can reuse the previous
      // module from memory without making the intercepted HTTP request.
      const probe = await freshPage();
      let release;
      const paused = new Promise((resolve) => {
        release = resolve;
      });
      const pattern = /\/assets\/document-contact-[^/]+\.js$/;
      await probe.route(pattern, async (route) => {
        await paused;
        return fail ? route.abort() : route.fallback();
      });
      try {
        await probe.goto(origin + paths.locacao, { waitUntil: "domcontentloaded" });
        await probe.getByRole("button", { name: "Solicitar visita", exact: true }).click();
        const initial = probe.locator("dialog[open] .cs-contact-form");
        await initial.getByLabel(/Seu nome/).fill("Teste local");
        await initial.getByLabel(/Turno/).selectOption("Tarde");
        await initial.getByRole("checkbox").check();
        assert.equal(await initial.locator("[type=submit]").isDisabled(), true);
        await initial.getByLabel(/Seu nome/).press("Enter");
        release();
        if (fail) {
          await probe.getByRole("button", { name: "Tentar novamente", exact: true }).click();
        }
        const active = probe.locator(".cs-contact-form:visible");
        await active.locator("[type=submit]:enabled").waitFor();
        assert.equal(await active.getByLabel(/Seu nome/).inputValue(), "Teste local");
        assert.equal(await active.getByLabel(/Turno/).inputValue(), "Tarde");
        assert.equal(await active.getByRole("checkbox").isChecked(), true);
        await probe.keyboard.press("Escape");
      } finally {
        release();
        await probe.context().close();
      }
    }
  await open("locacao");
  await checkSize("ficha");
  const visit = page.getByRole("button", { name: "Solicitar visita", exact: true }).first();
  if (await visit.count()) {
    await visit.click();
    await page.locator('.cs-contact-form input[autocomplete="name"]:enabled').first().waitFor();
    await page.keyboard.press("Escape");
  } else {
    assert.equal(brand, "morar");
    const link = page.getByRole("link", { name: /Solicitar visita/ }).first();
    assert.equal(new URL(await link.getAttribute("href")).hostname, "wa.me");
  }
  await page.locator(".cs-gallery-tile-0").click();
  await page.locator(".cs-lightbox").waitFor();
  await checkSize("acumulado após galeria", false);
  await page.keyboard.press("Escape");
  assert.equal(leads, 0);
  assert.deepEqual(errors, []);
  await page.context().close();
  console.log(brand, "OK");
}

(async () => {
  const browser = useWebKit
    ? await webkit.launch()
    : await chromium.launch({ channel: process.env.AUDIENCE_CHROME_CHANNEL || "chrome" });
  try {
    for (const [brand, paths] of Object.entries(routes)) await check(browser, brand, paths);
  } finally {
    await browser.close();
  }
})();
