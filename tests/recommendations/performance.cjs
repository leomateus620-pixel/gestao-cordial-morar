// Only same-origin, local GETs. A new browser context per cold load.
const { chromium, webkit, devices } = require(
  process.env.SITE_AUDIENCE_PLAYWRIGHT_PACKAGE || "playwright",
);
const { randomUUID } = require("node:crypto");
const assert = require("node:assert/strict");
const engines = {
  desktop: {},
  android: { ...devices["Pixel 5"], viewport: { width: 360, height: 740 }, deviceScaleFactor: 2 },
  iphone: { ...devices["iPhone 13"] },
};
const sale = "/buscar?finalidade=venda&tipo=Casa&precoMin=200000&precoMax=300000";
async function measure(browser, device, net, brand, name, path, feature, round) {
  const run = net + "-" + randomUUID();
  const context = await browser.newContext({
    ...engines[device],
    serviceWorkers: "block",
    extraHTTPHeaders: { "x-qa-run": run, "x-qa-feature": feature },
  });
  const origin = "http://" + brand + ".localhost:5208";
  let bytes = 0,
    js = 0,
    requests = 0,
    images = 0,
    recCalls = 0,
    panelDownloads = 0,
    errors = 0;
  const page = await context.newPage();
  try {
    if (device === "android") {
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
    }
    await context.route("**/*", (route) => {
      const r = route.request(),
        u = new URL(r.url());
      if (u.pathname.endsWith("/recommendations")) recCalls++;
      if (/\/assets\/controller-[^/]+\.(js|css)$/.test(u.pathname)) panelDownloads++;
      return r.method() === "GET" &&
        u.origin === origin &&
        !/\/(audience|performance|leads|analytics|insights)/.test(u.pathname)
        ? route.continue()
        : route.abort();
    });
    page.on("pageerror", () => {
      errors++;
    });
    page.on("response", (r) => {
      if (!r.ok()) return;
      const size = Number(r.headers()["content-length"] || 0);
      requests++;
      bytes += size;
      if (r.request().resourceType() === "image") images++;
      if (new URL(r.url()).pathname.endsWith(".js")) js += size;
    });
    await page.addInitScript((brand) => {
      localStorage.setItem(brand + ":recommendations:preference:v1", "granted");
      const metrics = (window.__metrics = { cls: null, lcp: null });
      for (const type of ["layout-shift", "largest-contentful-paint"]) {
        if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
        if (type === "layout-shift") metrics.cls = 0;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            if (type === "layout-shift") {
              if (!e.hadRecentInput) metrics.cls += e.value;
            } else metrics.lcp = Math.round(e.startTime);
          }
        }).observe({ type, buffered: true });
      }
    }, brand);
    const res = await page.goto(origin + path, { waitUntil: "load", timeout: 40000 });
    assert.equal(res.status(), 200);
    await page.waitForFunction(
      () => performance.getEntriesByName("site:controls").length > 0,
      null,
      { timeout: 15000 },
    );
    await page.waitForTimeout(600);
    // Measure frame intervals while scrolling the rendered results. This is a lab
    // responsiveness proxy, not INP or hardware touch latency.
    const frameP95 = await page.evaluate(async () => {
      const gaps = [];
      let previous;
      for (let i = 0; i < 36; i++) {
        const now = await new Promise(requestAnimationFrame);
        if (previous) gaps.push(now - previous);
        previous = now;
        window.scrollBy({ top: 8, behavior: "instant" });
      }
      return Math.round(gaps.sort((a, b) => a - b)[Math.ceil(gaps.length * 0.95) - 1] * 10) / 10;
    });
    const result = await page.evaluate(() => ({
      ...window.__metrics,
      ready: Math.round(performance.getEntriesByName("site:controls")[0].startTime),
      brand: document.querySelector("[data-site-shell]")?.dataset.siteShell,
      auto: document.querySelector("[data-recommendations-root]")?.dataset.autoEnabled,
      panel: !!document.querySelector("[data-recommendations-panel]:not([hidden])"),
      overflow: document.documentElement.scrollWidth > innerWidth,
    }));
    console.log(
      JSON.stringify({
        device,
        feature,
        round,
        frameP95,
        net,
        name,
        requests,
        bytes,
        js,
        images,
        recCalls,
        panelDownloads,
        errors,
        ...result,
      }),
    );
    assert.equal(result.brand, brand);
    assert.equal(result.auto, feature === "on" ? "true" : undefined);
    assert.equal(recCalls, 0);
    assert.equal(result.panel, false);
    assert.equal(panelDownloads, 0);
    assert.equal(errors, 0);
    assert.equal(result.overflow, false);
    assert.ok(js > 0);
  } finally {
    await context.close();
  }
}
(async () => {
  const chrome = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  );
  const safari = await webkit.launch();
  console.error("Chromium", chrome.version(), "WebKit", safari.version());
  const jobs = [];
  for (const net of ["4G", "3G"])
    for (const device of ["android", "iphone"])
      for (const [i, brand] of ["cordial", "morar"].entries()) {
        for (let round = 1; round <= 3; round++)
          for (const feature of (round + i) % 2 ? ["off", "on"] : ["on", "off"])
            jobs.push([device, net, brand, "busca", sale, feature, round]);
      }
  const worker = async () => {
    while (jobs.length) {
      const job = jobs.shift();
      try {
        await measure(job[0] === "iphone" ? safari : chrome, ...job);
      } catch (error) {
        console.error(...job, error.message);
        process.exitCode = 1;
      }
    }
  };
  try {
    await worker();
  } finally {
    await chrome.close();
    await safari.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
