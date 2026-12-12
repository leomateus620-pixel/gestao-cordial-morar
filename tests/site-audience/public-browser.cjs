const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(
  process.env.SITE_AUDIENCE_PLAYWRIGHT_PACKAGE || "playwright",
);
const built = process.argv.includes("--built");
const noticeOnly = process.argv.includes("--notice-only");
const fixturePort = noticeOnly ? 5218 : built ? 5208 : 5198;
const fixtureStorage = `http://127.0.0.1:${fixturePort + 1}`;
const state = async () => fetch(`${fixtureStorage}/__qa/audience`).then((r) => r.json());
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const uuid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
function count(data, brand, kind) {
  return data.events.find((item) => item.brand === brand && item.kind === kind)?.total ?? 0;
}
function delta(before, after, brand, kind) {
  return count(after, brand, kind) - count(before, brand, kind);
}
async function totals(before, brand, expected, stage) {
  const latest = Date.now() + 10000;
  while (Date.now() < latest) {
    const snapshot = await state();
    if (Object.entries(expected).every(([k, v]) => delta(before, snapshot, brand, k) === v)) {
      const other = brand === "cordial" ? "morar" : "cordial";
      for (const row of snapshot.events.filter((r) => r.brand === other))
        assert.equal(row.total, count(before, other, row.kind), "other brand changed: " + row.kind);
      console.log(stage, brand, JSON.stringify(expected));
      return snapshot;
    }
    await sleep(200);
  }
  const snapshot = await state();
  console.error(stage, brand, JSON.stringify({ before, after: snapshot, expected }));
  throw new Error("unexpected event totals");
}
const configs = {
  desktop: {
    launch: () => chromium.launch({ channel: "chrome" }),
    context: { viewport: { width: 1365, height: 900 } },
  },
  android: { launch: () => chromium.launch({ channel: "chrome" }), context: devices["Pixel 7"] },
  iphone: { launch: () => webkit.launch(), context: devices["iPhone 13"] },
};
async function guardedContext(browser, settings) {
  const context = await browser.newContext(settings);
  await context.route(/^https?:\/\//, async (route) => {
    const url = new URL(route.request().url());
    if (
      url.hostname.endsWith(".localhost") ||
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1"
    )
      await route.continue();
    else
      await route.fulfill({
        status: 200,
        body: "Local browser fixture intercepted external navigation.",
      });
  });
  return context;
}
async function beforeHydration(browser, settings, brand) {
  const context = await guardedContext(browser, settings);
  const before = await state();
  try {
    // Hold the application bundle while the actual server-rendered links remain usable.
    const page = await context.newPage();
    const origin = `http://${brand}.localhost:${fixturePort}`;
    const html = await (await context.request.get(origin)).text();
    const main = [...html.matchAll(/<script[^>]*type="module"[^>]*src="([^"]+)"/g)]
      .map(([, src]) => src)
      .find((src) => /tanstack-start-dev-client-entry|\/assets\/index-[^/]+\.js/.test(src));
    assert.ok(main, "expected hydration module");
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    let held = false;
    await page.route(new URL(main, origin).href, async (route) => {
      held = true;
      await gate;
      await route.continue().catch(() => {});
    });
    try {
      await page.goto(origin, { waitUntil: "commit" });
      await totals(before, brand, { session_start: 1, page_view: 1 }, "SSR before hydration");
      assert.ok(held);
      assert.equal(
        await page.locator("[data-site-audience-initial]").getAttribute("data-attached"),
        null,
      );
      const card = page.locator('a[data-site-audience-link*="property_click"]').first();
      await card.click({ noWaitAfter: true });
      await page.locator(".cs-detail-page").waitFor();
      await totals(
        before,
        brand,
        { session_start: 1, page_view: 2, property_click: 1, property_view: 1 },
        "native card before hydration",
      );
    } finally {
      release();
    }
    await page
      .locator('[data-site-audience-initial][data-attached="true"]')
      .waitFor({ state: "attached" });
    await page.goto("about:blank", { waitUntil: "networkidle" });
    await totals(
      before,
      brand,
      { session_start: 1, page_view: 2, property_click: 1, property_view: 1 },
      "hydration keeps counts",
    );
  } finally {
    await context.close();
  }
}

async function verifyNoticeOnly(browser, settings) {
  const brand = "morar";
  const browserContext = await guardedContext(browser, settings);
  const before = await state();
  try {
    const page = await browserContext.newPage();
    const origin = `http://morar.localhost:${fixturePort}`;
    const endpoint = origin + "/api/morar-site/audience";
    const identityKey = "morar:audience:identity:v1";
    const notice =
      "Aviso de teste: as métricas consentidas da Morar usam identificador aleatório para medir a navegação.";
    let returnNotice = false;
    await page.route(endpoint, async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      await route.fulfill({
        json: {
          enabled: true,
          policyVersion: "qa-v1",
          ...(returnNotice ? { notice } : {}),
        },
      });
    });
    await page.goto(origin + "/privacidade");
    await page.getByText(/A política de privacidade está em preparação/).waitFor();
    assert.equal(await page.getByRole("button", { name: "Aceitar audiência" }).count(), 0);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), identityKey), null);
    returnNotice = true;
    await page.reload();
    await page.getByRole("heading", { name: "Quais dados coletamos ao navegar" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Aceitar audiência" }).count(), 0);
    await totals(
      before,
      brand,
      { session_start: 1, page_view: 1 },
      "published notice without banner",
    );
    const expired = await page.evaluate((key) => {
      const identity = JSON.parse(localStorage.getItem(key));
      identity.expiresAt = Date.now() - 1;
      localStorage.setItem(key, JSON.stringify(identity));
      return identity.visitorId;
    }, identityKey);
    await page.reload();
    await totals(
      before,
      brand,
      { session_start: 2, page_view: 2 },
      "expired local visitor is replaced",
    );
    const current = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)).visitorId,
      identityKey,
    );
    assert.notEqual(current, expired);
  } finally {
    await browserContext.close();
  }
}
async function submitFixtureLead(page, brand) {
  await page.getByRole("button", { name: "Solicitar visita", exact: true }).click();
  const form = page.locator(".cs-contact-form");
  await form.getByLabel("Seu nome").fill("Validação Audiência");
  await form.getByLabel("Telefone / WhatsApp").fill("55999999999");
  await form
    .getByLabel(/Mensagem \(opcional/)
    .fill("Teste local de formulário persistido para a audiência.");
  await form.getByLabel(/Dia preferido/).selectOption("Terça-feira");
  await form.getByLabel(/Turno/).selectOption("Manhã");
  await form.getByRole("checkbox").check();
  const lead = page.waitForResponse(
    (r) => r.url().endsWith("/leads") && r.request().method() === "POST",
  );
  await form.getByRole("button", { name: /Enviar/ }).click();
  const response = await lead;
  const payload = response.request().postDataJSON();
  assert.deepEqual(payload.visit, { day: "Terça-feira", shift: "Manhã" });
  assert.equal(payload.reference, brand === "cordial" ? "1001" : "2001");
  assert.equal(payload.operation, "venda");
  await page.getByText("Pedido recebido. A equipe vai combinar o horário contigo").waitFor();
  assert.equal(response.status(), 201);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(typeof body.audienceProof, "string");
}
async function switchIntake(unavailable) {
  const response = await fetch(`${fixtureStorage}/__qa/availability`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ unavailable }),
  });
  assert.equal(response.ok, true);
}
async function directAndUnavailable(browser, settings, brand, url) {
  const context = await guardedContext(browser, settings);
  try {
    const page = await context.newPage();
    const intake = (response) =>
      response.url().endsWith("/audience") && response.request().method() === "POST";
    let before = await state();
    const accepted = page.waitForResponse(intake);
    await page.goto(url);
    const initial = await accepted;
    assert.equal(initial.status(), 204);
    const batch = initial.request().postDataJSON();
    assert.equal(batch.events[0].kind, "session_start");
    assert.equal(batch.events[0].attribution, undefined);
    await totals(
      before,
      brand,
      { page_view: 1, property_view: 1, property_click: 0, session_start: 1 },
      "direct without acquisition",
    );

    before = await state();
    await switchIntake(true);
    try {
      const rejected = page.waitForResponse(intake);
      await page.reload();
      assert.equal((await rejected).status(), 503);
      await submitFixtureLead(page, brand);
      assert.equal((await state()).persistedLeads[brand] - before.persistedLeads[brand], 1);
      await totals(
        before,
        brand,
        { page_view: 0, property_view: 0, form_received: 0 },
        "intake failure leaves lead flow available",
      );
    } finally {
      await switchIntake(false);
    }
  } finally {
    await context.close();
  }
}
async function walk(browser, settings, brand, extended) {
  const context = await guardedContext(browser, settings);
  let before = await state();
  const page = await context.newPage();
  const origin = `http://${brand}.localhost:${fixturePort}`;
  const api = "/api/" + brand + "-site/audience";
  const idA = uuid(brand === "cordial" ? 100 : 110);
  const idB = uuid(brand === "cordial" ? 101 : 111);
  const notices = [];
  const outgoing = [];
  page.on("pageerror", (e) => notices.push(e.message));
  page.on("request", (req) => {
    if (req.method() === "POST" && req.url().endsWith(api)) outgoing.push(req.postDataJSON());
  });
  page.on("response", (res) => {
    if (
      res.request().method() === "POST" &&
      (res.url().includes(api) || res.url().endsWith("/leads"))
    )
      console.log("HTTP", brand, res.url().slice(origin.length), res.status());
  });
  try {
    await page.goto(origin + "/?utm_source=qa&utm_medium=cpc&utm_campaign=acceptance");
    await totals(before, brand, { session_start: 1, page_view: 1 }, "fresh browser");
    assert.equal(await page.getByRole("button", { name: "Aceitar audiência" }).count(), 0);
    assert.equal(outgoing[0].events[0].attribution?.campaign, "acceptance");
    if (settings.isMobile)
      await page.getByRole("button", { name: "Abrir menu", exact: true }).click();
    const nav = page.getByRole("navigation", {
      name: settings.isMobile ? "Menu móvel" : "Navegação principal",
    });
    await nav.getByRole("link", { name: "Comprar", exact: true }).click();
    await page.waitForURL(/\/buscar\?finalidade=venda/);
    await totals(before, brand, { session_start: 1, page_view: 2, menu_click: 1 }, "Comprar");
    await page.getByRole("button", { name: /Filtros \(/ }).click();
    await page.locator('input[name="dormitorios"]').fill("2");
    await page.getByRole("button", { name: /Ver resultados/ }).click();
    await page.waitForURL(/dormitorios=2/);
    await page.locator(".cs-results-toolbar [aria-busy=false]").waitFor();
    await totals(before, brand, { search: 1, page_view: 2, menu_click: 1 }, "explicit search");
    const listingA = page
      .locator(".cs-property-card")
      .filter({ hasText: brand === "cordial" ? "1001" : "2001" })
      .first();
    await listingA.getByRole("button", { name: "Salvar nos favoritos" }).click();
    await listingA.getByRole("button", { name: "Remover dos favoritos" }).waitFor();
    await totals(before, brand, { favorite_change: 1, property_click: 0 }, "favorite");
    if (brand === "cordial") {
      await listingA.getByRole("button", { name: "Adicionar à minha seleção" }).click();
      await totals(before, brand, { selection_change: 1, property_click: 0 }, "selection");
      await listingA.getByRole("button", { name: "Visualização rápida" }).click();
      await page.getByRole("dialog").waitFor();
      await totals(
        before,
        brand,
        { page_view: 2, property_view: 0, quick_view: 1, property_click: 0 },
        "quick view",
      );
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
    }
    await listingA.locator("a.cs-card-arrow").click();
    await page.waitForURL((url) => url.pathname.endsWith(idA));
    await totals(before, brand, { page_view: 3, property_view: 1, property_click: 1 }, "A");
    await page
      .getByRole("button", { name: /Ampliar foto 1 de/ })
      .first()
      .click();
    await page.getByRole("button", { name: "Fechar galeria" }).click();
    await totals(
      before,
      brand,
      { gallery_open: 1, property_click: 1, property_view: 1 },
      "gallery",
    );
    await page.locator(".cs-property-card a.cs-card-arrow").first().click();
    await page.waitForURL((url) => url.pathname.endsWith(idB));
    await totals(before, brand, { page_view: 4, property_view: 2, property_click: 2 }, "B");
    await page.locator(".cs-property-card a.cs-card-arrow").first().click();
    await page.waitForURL((url) => url.pathname.endsWith(idA));
    await totals(before, brand, { page_view: 5, property_view: 3, property_click: 3 }, "A again");
    const currentProperty = page.url();
    const popupEvent = context.waitForEvent("page");
    await page
      .locator(".cs-listing-actions")
      .getByRole("link", { name: "Conversar no WhatsApp" })
      .click();
    const popup = await popupEvent;
    await popup.close();
    await page.bringToFront();
    await totals(before, brand, { page_view: 5, whatsapp_click: 1 }, "WhatsApp");
    await submitFixtureLead(page, brand);
    const completed = await totals(
      before,
      brand,
      { page_view: 5, property_view: 3, property_click: 3, form_received: 1, whatsapp_click: 1 },
      "campaign journey",
    );
    assert.equal(completed.persistedLeads[brand] - before.persistedLeads[brand], 1);
    assert.ok(
      outgoing
        .flatMap((batch) => batch.events)
        .filter((e) => e.kind === "property_view")
        .every((e) => e.navigation === "navigation"),
    );
    if (!extended) {
      // Flush pagehide keepalive work before the next brand takes its baseline.
      await page.goto("about:blank", { waitUntil: "networkidle" });
      return;
    }

    await page.reload();
    await totals(
      before,
      brand,
      { session_start: 1, page_view: 6, property_view: 4, property_click: 3 },
      "reload",
    );
    const measured = outgoing
      .flatMap((batch) => batch.events)
      .filter((e) => e.kind === "property_view");
    assert.equal(measured.at(-1).navigation, "reload");
    const tab = await context.newPage();
    await tab.goto(currentProperty);
    await totals(
      before,
      brand,
      { session_start: 1, page_view: 7, property_view: 5, property_click: 3 },
      "second tab direct",
    );
    await tab.bringToFront();
    await tab.waitForFunction(
      async (key) =>
        (await navigator.locks.query()).held.filter((lock) => lock.name === key).length === 1,
      brand + ":audience:activity:v1",
    );
    const identityKey = brand + ":audience:identity:v1";
    const original = await tab.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)),
      identityKey,
    );
    await tab.evaluate((key) => {
      const item = JSON.parse(localStorage.getItem(key));
      item.lastActivity = Date.now() - 31 * 60 * 1000;
      localStorage.setItem(key, JSON.stringify(item));
    }, identityKey);
    await tab.reload();
    await totals(
      before,
      brand,
      { session_start: 2, page_view: 8, property_view: 6, property_click: 3 },
      "session expiry",
    );
    const next = await tab.evaluate((key) => JSON.parse(localStorage.getItem(key)), identityKey);
    assert.notEqual(original.sessionId, next.sessionId);
    assert.equal(original.visitorId, next.visitorId);
    const legacyDenial = (brand) =>
      localStorage.setItem(
        brand + ":audience:preference:v1",
        JSON.stringify({ choice: "denied", policyVersion: "previous-policy" }),
      );
    await tab.evaluate(legacyDenial, brand);
    await page.reload();
    await tab.reload();
    await sleep(500);
    await totals(
      before,
      brand,
      { session_start: 2, page_view: 8, property_view: 6, property_click: 3 },
      "revoked both tabs",
    );
    assert.equal(await tab.evaluate((key) => localStorage.getItem(key), identityKey), null);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), identityKey), null);

    const denied = await guardedContext(browser, settings);
    try {
      const p = await denied.newPage();
      await p.addInitScript(legacyDenial, brand);
      await p.goto(currentProperty);
      await p.getByRole("heading", { level: 1 }).first().waitFor();
      await sleep(500);
      await totals(
        before,
        brand,
        { session_start: 2, page_view: 8, property_view: 6, property_click: 3 },
        "denied before ID",
      );
      assert.equal(await p.evaluate((key) => localStorage.getItem(key), identityKey), null);
    } finally {
      await denied.close();
    }
    await directAndUnavailable(browser, settings, brand, currentProperty);
  } catch (e) {
    console.error(
      "journey error",
      brand,
      page.url(),
      notices,
      outgoing.flatMap((batch) => batch.events.map((event) => event.kind)),
    );
    throw e;
  } finally {
    await context.close();
  }
}

(async () => {
  const requested = process.argv
    .slice(2)
    .filter((value) => !["--built", "--notice-only"].includes(value));
  for (const mode of requested.length ? requested : Object.keys(configs)) {
    assert.ok(configs[mode], "Choose desktop, android or iphone");
    const { launch, context } = configs[mode];
    const browser = await launch();
    try {
      if (noticeOnly) {
        await verifyNoticeOnly(browser, context);
      } else {
        for (const brand of ["cordial", "morar"]) {
          if (mode === "desktop") await beforeHydration(browser, context, brand);
          await walk(browser, context, brand, mode === "desktop");
        }
      }
      console.log("PASS", mode);
    } finally {
      await browser.close();
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
