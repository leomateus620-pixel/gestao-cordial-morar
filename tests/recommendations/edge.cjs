const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const { setup, launch, selector, sale, rent } = require("./browser.cjs");
const { uuid } = require("./catalog.cjs");
const scenarios = {
  async control({ page, open, active, read, idle, events }) {
    let attempts = 0;
    await page.addInitScript(() => {
      Math.random = () => 0.9;
    });
    await page.route("**/recommendations", async (route) => {
      attempts++;
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), exposure: 10 } });
    });
    await open(sale);
    await active(12);
    await delay(550);
    await idle();
    await page.clock.runFor(1500);
    await delay(300);
    assert.deepEqual(Object.keys(await read()).sort(), ["controlUntil", "pilot"]);
    assert.equal((await read()).pilot.slot, 90);
    assert.equal(events.filter((e) => e.kind === "recommendation_control").length, 1);
    assert.ok(!events.some((e) => e.kind === "recommendation_shown"));
    await open(sale);
    await active(12);
    await idle();
    assert.equal(attempts, 1);
  },
  async staleGoal({ page, open, active, read, idle, calls, cards }, brand) {
    let release;
    const wait = new Promise((resolve) => {
      release = resolve;
    });
    let held = false;
    await page.route(
      "**/recommendations",
      async (route) => {
        const response = await route.fetch();
        held = true;
        await wait;
        await route.fulfill({ response }).catch(() => {});
      },
      { times: 1 },
    );
    await open(sale);
    await active(12);
    await delay(650);
    assert.ok(held);
    await open(rent);
    release();
    await idle();
    assert.ok(!(await read())?.shown);
    await page.clock.runFor(16000);
    await active(12);
    await cards();
    assert.equal(calls.at(-1).intent.filters.finalidade, "aluguel");
    assert.deepEqual((await read()).list.ids, [uuid(brand, 6), uuid(brand, 9)]);
  },

  async changeGoal({ open, active, cards, read, tap, idle, calls, page }, brand) {
    await open(sale);
    await active(12);
    await cards();
    const original = await read();
    await tap("close");
    await open(rent);
    await active(12);
    await idle();
    assert.equal(calls.length, 1);
    await tap("trigger");
    await cards();
    assert.deepEqual(calls.at(-1).savedIds, original.list.ids);
    await tap("refresh");
    await cards();
    assert.deepEqual((await read()).list.ids, [uuid(brand, 6), uuid(brand, 9)]);
    assert.deepEqual((await read()).shown, original.shown);
    assert.equal(calls.at(-1).mode, "manual");
    await tap("close");
    await page.reload();
    await active(12);
    await idle();
    assert.equal(calls.length, 3);
  },
  async unsure({ open, active, tap, page, calls, idle }) {
    await open("/buscar?tipo=Casa&finalidade=venda");
    await active(12);
    await idle();
    await tap("trigger");
    const link = page.getByRole("link", { name: "Ir para a busca" });
    await link.waitFor();
    assert.equal(await link.getAttribute("href"), "/buscar");
    assert.equal(calls.length, 0);
  },
  async favoriteRemoval({ open, page }, brand) {
    await open(sale);
    const button = page.locator("button[data-favorite-id]").first();
    const id = await button.getAttribute("data-favorite-id");
    const favorites = () =>
      page.evaluate(
        (brand) =>
          JSON.parse(sessionStorage.getItem(brand + ":recommendations:visit:v2"))
            .intent.signals.filter((s) => s.kind === "favorite")
            .map((s) => s.id),
        brand,
      );
    await button.click();
    await delay(400);
    assert.deepEqual(await favorites(), [id]);
    await button.click();
    await delay(200);
    assert.deepEqual(await favorites(), []);
  },
  async reading({ open, page, active }, brand) {
    await open(sale);
    const url = await page.locator("a[data-public-property]").first().getAttribute("href");
    await open(url);
    const details = () =>
      page.evaluate(
        (brand) =>
          JSON.parse(
            sessionStorage.getItem(brand + ":recommendations:visit:v2"),
          ).intent.signals.filter((s) => s.kind === "detail"),
        brand,
      );
    await active(2);
    assert.equal((await details()).length, 0);
    await page.evaluate(() => window.dispatchEvent(new Event("scroll")));
    await active(2);
    assert.equal((await details()).length, 0);
    await active(2);
    assert.equal((await details()).length, 1);
  },

  async navigation({ page, calls, events, open, tap, active, read, cards, idle }) {
    await open("/");
    const form = page.locator(".hs-form");
    await form.locator("button[type=submit]").first().click();
    await page.waitForURL(/\/buscar/);
    await open(sale);
    await active(12);
    await cards();
    const shown = await read();
    await tap("close");
    await page.evaluate(() => scrollTo(0, 320));
    await page.clock.runFor(1100);
    const y = await page.evaluate(() => scrollY);
    assert.ok(y > 0);
    await tap("trigger");
    await cards();
    await page
      .locator(selector("whatsapp"))
      .first()
      .evaluate((a) => {
        // Record both activations of one link, cancelling the actual navigation.
        document.addEventListener("click", (event) => event.preventDefault(), { once: true });
        a.click();
        document.addEventListener("click", (event) => event.preventDefault(), { once: true });
        a.click();
      });
    await page.clock.runFor(1200);
    const link = page.locator(selector("card") + " a[data-public-property]").first();
    await link.click();
    await page.waitForURL(/\/imovel\//);
    await page.locator(selector("trigger")).waitFor({ state: "attached" });
    await page.clock.runFor(1500);
    await idle();
    await page.goBack({ waitUntil: "load" });
    await page.locator(selector("trigger")).waitFor({ state: "attached" });
    await page.clock.runFor(1500);
    await idle();
    assert.equal(await page.evaluate(() => scrollY), y);
    assert.deepEqual((await read()).shown, shown.shown);
    const actions = events.filter((e) => e.placement?.startsWith("suggestion_"));
    assert.equal(
      actions.filter((e) => e.kind === "recommendation_shown" && e.placement === "suggestion_auto")
        .length,
      1,
    );
    assert.equal(actions.filter((e) => e.kind === "recommendation_dismiss").length, 1);
    assert.equal(actions.filter((e) => e.kind === "recommendation_open").length, 1);
    assert.equal(actions.filter((e) => e.kind === "whatsapp_click").length, 1);
    assert.equal(actions.filter((e) => e.kind === "property_click").length, 1);
    assert.ok(events.some((e) => e.kind === "property_view" && e.propertyId === shown.list.ids[0]));
    assert.ok(!events.some((e) => e.kind === "form_received"));
    assert.ok(
      actions.every((event) =>
        Object.keys(event).every((k) =>
          ["id", "kind", "page", "placement", "propertyId"].includes(k),
        ),
      ),
    );
    assert.ok(calls.every((body) => !("sessionId" in body) && !("visitorId" in body)));
  },
  async remount({ page, open, active, read, cards, idle, tap }) {
    await open(sale);
    await active(12);
    await cards();
    const state = await read();
    await tap("close");
    // Let the existing 45s refresh hydrate the document, then resume activity.
    const hydrated = page.evaluate(
      () =>
        new Promise((resolve) =>
          window.addEventListener("site:interactive", () => resolve(true), { once: true }),
        ),
    );
    await page.clock.runFor(35000);
    assert.equal(await Promise.race([hydrated, delay(6000).then(() => false)]), true);
    await page.clock.runFor(500);
    await page.locator(selector("trigger")).waitFor({ state: "attached" });
    await active(12);
    await idle();
    assert.deepEqual((await read()).shown, state.shown);
    assert.equal(await page.locator(selector("trigger")).count(), 1);
  },
  async freeText({ open, active, idle, calls, page }) {
    await open(sale + "&q=privado");
    await active(12);
    await idle();
    assert.equal(calls.length, 0);
    assert.ok(
      !(await page.evaluate(() =>
        Object.entries(sessionStorage)
          .filter(([k]) => k.includes(":recommendations:"))
          .some(([, v]) => v.includes("privado")),
      )),
    );
  },

  async race({ context, page, open, active, calls, visible, read }, brand) {
    // Keep two candidates focused to model two simultaneously eligible tabs. Locks and
    // storage stay native and shared. Real browsers often blur one before this point.
    const other = await context.newPage();
    for (const p of [page, other])
      await p.addInitScript(() =>
        Object.defineProperty(document, "hasFocus", { value: () => true }),
      );
    // Hold the response in flight so the loser cannot depend on the winner
    // having already displayed its panel or having written the cooldown.
    let release;
    const pending = new Promise((resolve) => {
      release = resolve;
    });
    let attempts = 0;
    await context.route("**/recommendations", async (route) => {
      attempts++;
      await pending;
      await route.fallback();
    });
    await Promise.all([open(sale), open(sale, other)]);
    try {
      await active(12, [page, other]);
      for (let i = 0; !attempts && i < 120; i++) await delay(50);
      await delay(350);
      const held = await page.evaluate(async () =>
        (await navigator.locks.query()).held.map((lock) => lock.name),
      );
      assert.ok(held.includes(brand + ":recommendations:state:v1:auto"));
      assert.equal(attempts, 1);
      assert.ok(!(await read())?.shown);
    } finally {
      release();
    }
    await delay(1000);
    assert.equal(calls.length, 1);
    assert.equal(Number(await visible("panel")) + Number(await visible("panel", other)), 1);
    assert.ok((await read())?.shown);
    await page.reload();
    await other.reload();
    await active(12, [page, other]);
    await delay(350);
    assert.equal(calls.length, 1);
    assert.ok(!(await visible("panel")) && !(await visible("panel", other)));
  },
  async privacy({ open, active, idle, calls, tap, cards }) {
    await open(sale);
    await active(12);
    await idle();
    assert.equal(calls.length, 0);
    await tap("trigger");
    await cards();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].mode, "manual");
  },
  async optIn({ open, active, tap, idle, page, cards, read, visible, calls, preference }) {
    await open(sale);
    await active(12);
    await idle();
    assert.equal(calls.length, 0);
    await tap("trigger");
    await cards();
    await tap("optin");
    await delay(200);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), preference), "granted");
    assert.equal((await read())?.shown, undefined);
    if (await visible("panel")) await tap("close");
    await open(sale);
    await active(12);
    await cards();
    assert.ok((await read()).shown);
    await page.reload({ waitUntil: "load" });
    await page.locator(selector("trigger")).waitFor({ state: "attached" });
    await active(12);
    await idle();
    assert.deepEqual(
      calls.map((call) => call.mode),
      ["manual", "auto"],
    );
  },
  async quota({ open, active, idle, read }) {
    await open(sale);
    await active(12);
    await delay(610);
    await idle();
    assert.ok(!(await read())?.shown);
  },
  async hidden({ page, open, active, calls, idle }) {
    await open(sale);
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await active(14);
    await idle();
    assert.equal(calls.length, 0);
  },
  async blockedInteraction({ page, open, active, calls, idle, cards }) {
    await open(sale);
    await page.clock.runFor(16000);
    await idle();
    assert.equal(calls.length, 0);
    await page.evaluate(() => {
      const d = document.createElement("dialog");
      document.body.append(d);
      d.showModal();
    });
    await active(12);
    assert.equal(calls.length, 0);
    await page.evaluate(() => document.querySelector("dialog[open]").remove());
    await active(12);
    await cards();
    assert.equal(calls.length, 1);
  },
  async slow({ page, open, active, idle, read, cards }, brand) {
    let release;
    const hold = new Promise((resolve) => {
      release = resolve;
    });
    let started = false;
    await page.route(
      "**/recommendations",
      async (route) => {
        started = true;
        await hold;
        await route.abort().catch(() => {});
      },
      { times: 1 },
    );
    await open(sale);
    await active(12);
    await delay(550);
    assert.equal(started, true);
    assert.ok(!(await read()).shown);
    await page.reload({ waitUntil: "load" });
    release();
    await page.locator(selector("trigger")).waitFor({ state: "attached" });
    await idle();
    assert.ok(!(await read()).shown);
    await page.clock.runFor(16000);
    await open(rent);
    await active(12);
    await cards();
    assert.deepEqual((await read()).list.ids, [uuid(brand, 6), uuid(brand, 9)]);
  },
  async invalid({ page, open, active, idle, read }) {
    await page.route("**/recommendations", (route) =>
      route.fulfill({ json: { items: [{ id: "fora" }], autoEnabled: true } }),
    );
    await open(sale);
    await active(12);
    await delay(420);
    await idle();
    assert.ok(!(await read())?.shown);
  },
  async empty({ open, active, idle, read, calls }) {
    await open(sale.replace("300000", "201000").replace("200000", "200001"));
    await active(12);
    await delay(420);
    await idle();
    assert.equal(calls.length, 1);
    assert.ok(!(await read())?.shown);
  },
  async clear({ page, open, tap, active, read, cards, preference, idle }) {
    await open(sale);
    await active(12);
    await cards();
    const shown = (await read()).shown;
    await tap("close");
    await tap("trigger");
    await cards();
    await tap("clear");
    await idle();
    assert.deepEqual(await read(), { shown });
    await open(sale);
    await active(12);
    await idle();
    await tap("trigger");
    await cards();
    await tap("optin");
    await delay(200);
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), preference), "denied");
    await open(sale);
    await active(12);
    await idle();
  },
};
(async () => {
  const browser = await launch("desktop");
  try {
    for (const brand of ["cordial", "morar"]) {
      for (const [name, test] of Object.entries(scenarios)) {
        if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) continue;
        for (const privacy of name === "privacy"
          ? ["missing", "denied", "optout", "blocked", "gpc"]
          : [name === "optIn" ? "missing" : name === "quota" ? "quota" : "granted"]) {
          const qa = await setup(browser, brand, "desktop", privacy);
          try {
            await test(qa, brand);
            assert.deepEqual(qa.errors, []);
            console.log(brand, name, privacy, "OK");
          } catch (error) {
            console.error(
              brand,
              name,
              privacy,
              error,
              qa.errors,
              qa.calls.map((c) => c.mode),
            );
            process.exitCode = 1;
          } finally {
            await qa.context.close();
          }
        }
      }
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
