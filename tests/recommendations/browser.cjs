// Use with preview.cjs only. The browser cannot send messages, leads or external requests.
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium, webkit, devices } = require(
  process.env.SITE_AUDIENCE_PLAYWRIGHT_PACKAGE || "playwright",
);
const { origin, patch, uuid } = require("./catalog.cjs");
const { join } = require("node:path");
const sale = "/buscar?finalidade=venda&tipo=Casa&precoMin=200000&precoMax=300000";
const rent = "/buscar?finalidade=aluguel&tipo=Apartamento&precoMax=2000";
const at = (time, day = 1) =>
  Date.parse("2026-01-" + String(day).padStart(2, "0") + "T" + time + ":00-03:00");
const day = 86400000;
const selector = (key) => "[data-recommendations-" + key + "]";
const launch = (device) =>
  device === "iphone"
    ? webkit.launch()
    : chromium.launch(
        process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
      );
const profile = {
  desktop: { viewport: { width: 1366, height: 840 } },
  android: { ...devices["Pixel 5"], viewport: { width: 360, height: 740 } },
  iphone: { ...devices["iPhone 13"] },
};
// Recommendations need no visitor opt-in. "missing" is a fresh browser; "denied" and
// "granted" are leftovers from the removed checkbox and must behave like "missing".
async function setup(browser, brand, device, privacy = "missing") {
  const site = origin(brand);
  const key = brand + ":recommendations:";
  const state = key + "state:v1";
  const preference = key + "preference:v1";
  const entries =
    privacy === "denied" || privacy === "granted" ? [{ name: preference, value: privacy }] : [];
  if (privacy === "optout")
    entries.push({
      name: brand + ":audience:preference:v1",
      value: JSON.stringify({ policyVersion: "qa-v1", choice: "denied" }),
    });
  const context = await browser.newContext({
    ...profile[device],
    reducedMotion: device === "iphone" ? "reduce" : "no-preference",
    serviceWorkers: "block",
    storageState: { cookies: [], origins: [{ origin: site, localStorage: entries }] },
  });
  const calls = [],
    events = [],
    errors = [];
  const page = await context.newPage();
  await page.clock.install({ time: new Date(at("19:00")) });
  await page.clock.pauseAt(new Date(at("19:01")));
  context.setDefaultTimeout(6000);
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  page.on("pageerror", (e) => errors.push(e.message));
  await context.route("**/*", (route) => {
    const r = route.request(),
      u = new URL(r.url());
    if (u.origin !== site) return route.abort();
    // The managed logo gateway is absent from the local build. Use the same brand’s
    // bundled logo for screenshots. The cold-load measurements do not use this hook.
    if (
      r.method() === "GET" &&
      u.pathname.startsWith("/__l5e/assets-v1/") &&
      u.pathname.endsWith("/logo-" + brand + "-imoveis.png")
    )
      return route.fulfill({
        path: join(
          __dirname,
          "../../public",
          brand + "-site",
          brand === "cordial" ? "logo.png" : "logo.jpg",
        ),
      });
    if (r.method() === "GET") return route.continue();
    if (u.pathname === "/api/" + brand + "-site/recommendations") calls.push(r.postDataJSON());
    else if (u.pathname === "/api/" + brand + "-site/audience")
      events.push(...r.postDataJSON().events);
    else return route.abort();
    return route.continue();
  });
  await context.addInitScript((privacy) => {
    if (privacy === "blocked")
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("Denied", "SecurityError");
        },
      });
    if (privacy === "gpc")
      Object.defineProperty(navigator, "globalPrivacyControl", { value: true });
    if (privacy === "quota") {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.includes(":recommendations:state:") && JSON.parse(value).shown)
          throw new DOMException("Quota", "QuotaExceededError");
        return set.call(this, key, value);
      };
    }
    window.__shifts = 0;
    if (PerformanceObserver.supportedEntryTypes.includes("layout-shift"))
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) if (!e.hadRecentInput) window.__shifts += e.value;
      }).observe({ type: "layout-shift", buffered: true });
  }, privacy);
  const open = async (path, p = page) => {
    const response = await p.goto(site + path, { waitUntil: "load" });
    assert.equal(response.status(), 200);
    await p.locator(selector("trigger")).waitFor({ state: "attached" });
    assert.equal(await p.locator(selector("root")).getAttribute("data-navigating"), "false");
  };
  const read = async () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), state);
  const visible = async (name, p = page) => p.locator(selector(name)).first().isVisible();
  const tap = async (name, p = page) => {
    const el = p.locator(selector(name)).first();
    await el.waitFor({ state: "visible" });
    const box = await el.boundingBox();
    assert.ok(box, name);
    await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  const active = async (seconds, pages = [page]) => {
    for (let n = 0; n < seconds; n += 2) {
      for (const p of pages) await p.mouse.move(35 + n, 112 + n);
      await page.clock.runFor(Math.min(2, seconds - n) * 1000);
    }
  };
  const idle = async () => {
    await delay(170);
    assert.equal(await visible("panel"), false);
    assert.equal(await visible("trigger"), true);
  };
  const cards = async () => {
    await page.locator(selector("card")).first().waitFor({ state: "visible" });
    await delay(220);
  };
  return {
    context,
    page,
    calls,
    events,
    errors,
    read,
    open,
    tap,
    active,
    visible,
    idle,
    cards,
    preference,
  };
}
const permissionTexts = [
  "Permitir abertura automática",
  "Com sua permissão",
  "Permissão salva neste navegador",
  "Abertura automática desativada",
  "Este navegador permite apenas a abertura manual",
  "Confira as permissões de privacidade do navegador",
];
async function noPermissionUi(page) {
  const panel = page.locator(selector("panel"));
  assert.equal(await panel.locator("input[type=checkbox]").count(), 0);
  const text = await panel.innerText();
  for (const t of permissionTexts) assert.ok(!text.includes(t), t);
  assert.equal(await panel.locator(selector("clear")).isVisible(), true);
}
async function verifyCards(page, brand, device, ids, label) {
  const desktop = device === "desktop";
  const visible = page.locator(selector("card"));
  assert.equal(await visible.count(), desktop ? ids.length : 1);
  const panel = page.locator(selector("panel"));
  const geometry = await panel.evaluate((el) => {
    const rect = (e) => e.getBoundingClientRect();
    const box = rect(el);
    const other = document.querySelectorAll(
      ".cs-mobile-contact,.ms-wa-float,.cs-whatsapp,.cs-header",
    );
    const overlaps = [...other].some((e) => {
      const b = rect(e);
      return (
        b.width &&
        b.height &&
        b.bottom > box.top &&
        b.top < box.bottom &&
        b.left < box.right &&
        b.right > box.left
      );
    });
    const controls = [...el.querySelectorAll("a,button")].filter((e) => e.offsetWidth);
    return {
      overlaps,
      fits:
        box.top >= 0 &&
        box.bottom <= innerHeight &&
        box.left >= 0 &&
        box.right <= innerWidth &&
        el.scrollWidth <= el.clientWidth + 1,
      targets: controls.every((e) => e.offsetHeight >= 44 && e.offsetWidth >= 44),
      animation: getComputedStyle(el).animationName,
    };
  });
  if (process.env.QA_SHOTS)
    await page.screenshot({
      path: join(process.env.QA_SHOTS, brand + "-" + device + "-" + label + ".png"),
      scale: "css",
    });
  assert.ok(geometry.targets && geometry.fits && !geometry.overlaps, JSON.stringify(geometry));
  await noPermissionUi(page);
  if (device === "iphone") assert.equal(geometry.animation, "none");
  for (const [i, id] of ids.entries()) {
    const card = visible.nth(desktop ? i : 0);
    assert.equal(await card.getAttribute("data-recommendations-card"), id);
    const index = [0, 1, 2].find((n) => id === uuid(brand, n));
    assert.notEqual(index, undefined);
    const ref = String((brand === "cordial" ? 1001 : 2001) + index);
    const a = card.locator(selector("whatsapp"));
    const whatsapp = new URL(await a.getAttribute("href"));
    assert.equal(whatsapp.origin, "https://wa.me");
    assert.equal(whatsapp.pathname, brand === "cordial" ? "/5500000000001" : "/5500000000002");
    assert.equal(await a.getAttribute("aria-label"), "WhatsApp sobre o imóvel " + ref);
    const detail = new URL(
      await card.locator("a[data-public-property]").getAttribute("href"),
      page.url(),
    );
    assert.ok(detail.pathname.startsWith("/imovel/") && detail.pathname.endsWith("-" + id));
    assert.equal(detail.origin, origin(brand));
    const canonical =
      brand === "cordial" ? "https://cordialimoveis.com" : "https://imobiliariamorarimoveis.com.br";
    assert.equal(
      whatsapp.searchParams.get("text"),
      "Olá! Tenho interesse no imóvel REF " + ref + ". " + canonical + detail.pathname,
    );
    if (!desktop && i < ids.length - 1) await page.locator(selector("next")).click();
  }
}
async function journey(browser, brand, device) {
  const qa = await setup(browser, brand, device);
  const { context, page, calls, events, errors, read, open, tap, active, visible, idle, cards } =
    qa;
  const ids = [0, 1, 2].map((n) => uuid(brand, n));
  try {
    await patch(brand);
    await open("/");
    await active(4);
    await idle();
    assert.equal(calls.length, 0);
    assert.equal(await read(), null);
    await page.goto("about:blank");
    await page.clock.setSystemTime(new Date(at("19:10")));
    await open(sale);
    await active(10);
    await idle();
    assert.equal(calls.length, 0);
    const layout = () =>
      page.evaluate(() => [
        window.__shifts,
        scrollY,
        document.querySelector(".cs-results-heading").getBoundingClientRect().top,
        document.activeElement.tagName,
      ]);
    const before = await layout();
    await active(2);
    await cards();
    const after = await layout();
    assert.deepEqual(after, before);
    const state = await read();
    assert.deepEqual(state.list.ids, ids);
    assert.ok(state.shown.at >= at("19:10") + 10000 && state.shown.at <= at("19:10") + 15000);
    assert.equal(calls.length, 1);
    await verifyCards(page, brand, device, ids, "auto");
    await tap("close");
    await idle();
    await page.clock.runFor(1000);
    await open(sale);
    await active(12);
    await idle();
    const second = await context.newPage();
    await open(sale, second);
    await active(12, [second]);
    assert.equal(await visible("panel", second), false);
    await second.close();
    await page.bringToFront();
    for (const t of [at("19:30"), at("19:10", 2), state.shown.at + 30 * day - 20000]) {
      await page.clock.setSystemTime(new Date(t));
      await open(sale);
      await active(12);
      await idle();
      assert.deepEqual(await read(), state);
    }
    assert.equal(calls.length, 1);
    await patch(brand, { id: ids[1], sold: true });
    await tap("trigger");
    await cards();
    assert.deepEqual(calls.at(-1).savedIds, ids);
    await verifyCards(page, brand, device, [ids[0], ids[2]], "manual");
    await tap("close");
    await patch(brand, { id: ids[1], price: 275000 });
    await tap("trigger");
    await cards();
    if (device !== "desktop") await tap("next");
    assert.match(await page.locator(selector("panel")).innerText(), /275\.000/);
    await tap("close");
    await patch(brand);
    await page.clock.setSystemTime(new Date(state.shown.at + 30 * day + 100));
    await open("/");
    await active(12);
    await idle();
    await open(rent);
    await active(12);
    await cards();
    assert.deepEqual((await read()).list.ids, [uuid(brand, 6), uuid(brand, 9)]);
    await tap("close");
    await page.clock.runFor(1500);
    assert.deepEqual(errors, []);
    const relevant = events.filter((e) => e.placement?.startsWith("suggestion_"));
    console.log(
      brand,
      device,
      "30d OK",
      state.shown.at - at("19:10"),
      "ms",
      JSON.stringify(relevant.map((e) => e.kind)),
      errors,
    );
  } finally {
    await patch(brand);
    await context.close();
  }
}
module.exports = { setup, journey, launch, sale, rent, selector, noPermissionUi };
if (require.main === module)
  (async () => {
    for (const device of process.argv.slice(2).length
      ? process.argv.slice(2)
      : Object.keys(profile)) {
      const browser = await launch(device);
      try {
        for (const brand of ["cordial", "morar"]) {
          try {
            await journey(browser, brand, device);
          } catch (e) {
            console.error(brand, device, e);
            process.exitCode = 1;
          }
        }
      } finally {
        await browser.close();
      }
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
