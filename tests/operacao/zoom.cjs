// Optional full Chromium test. Use an isolated profile without access to the user's browser.
const { chromium } = require(process.env.CRM_PLAYWRIGHT_MODULE || "playwright");
const { go, root, output } = require("./browser.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { mkdtempSync, writeFileSync, rmSync, mkdirSync } = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");

for (const zoom of [1.25, 2]) {
  test("Zoom nativo do navegador · " + zoom * 100 + "%", async (t) => {
    const temp = mkdtempSync(join(tmpdir(), "cordial-zoom-"));
    const extension = join(temp, "extension");
    mkdirSync(extension);
    writeFileSync(
      join(extension, "manifest.json"),
      JSON.stringify({
        name: "Zoom em ambiente de teste",
        version: "1.0",
        manifest_version: 3,
        background: { service_worker: "zoom.js" },
      }),
    );
    writeFileSync(join(extension, "zoom.js"), "chrome.runtime.onInstalled.addListener(() => {});");
    const ctx = await chromium.launchPersistentContext(join(temp, "profile"), {
      channel: "chromium",
      headless: true,
      args: ["--disable-extensions-except=" + extension, "--load-extension=" + extension],
      locale: "pt-BR",
      timezoneId: "America/Sao_Paulo",
      reducedMotion: "reduce",
      viewport: { width: 1363, height: 936 },
    });
    t.after(async () => {
      await ctx.close();
      rmSync(temp, { recursive: true, force: true });
    });
    const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
    await ctx.route("**/*", (r) =>
      new URL(r.request().url()).origin === new URL(root).origin ? r.continue() : r.abort(),
    );
    const p = ctx.pages()[0];
    p.setDefaultTimeout(8000);
    await p.clock.setFixedTime(new Date("2026-12-12T22:40:00-03:00"));
    await go(p, "combined");
    await p.locator(".result-scope").waitFor();
    const actual = await worker.evaluate(async (scale) => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.tabs.setZoom(tab.id, scale);
      return chrome.tabs.getZoom(tab.id);
    }, zoom);
    assert.ok(Math.abs(actual - zoom) < 0.001);
    await p.waitForFunction((z) => Math.abs(innerWidth - 1363 / z) < 2, zoom);
    const snap = async (name) => {
      await p.evaluate(() => document.fonts.ready);
      const dimensions = await p.evaluate(() => [
        innerWidth,
        innerHeight,
        document.documentElement.scrollWidth,
      ]);
      assert.ok(dimensions[2] <= dimensions[0], name);
      t.diagnostic(name + " " + dimensions.join(" × "));
      await p.screenshot({
        path: join(output, "zoom-" + zoom * 100 + "-" + name + ".png"),
        animations: "disabled",
      });
    };
    await snap("resultados");
    for (const ratio of [0.5, 0.06, 0.94])
      for (const agency of ["morar", "cordial", "todas"]) {
        const target = p.locator('header [data-brand="' + agency + '"]').filter({ visible: true });
        const rect = await target.boundingBox();
        await target.click({ position: { x: rect.width * ratio, y: rect.height / 2 } });
        await p.waitForURL(
          (url) =>
            url.hash.startsWith("#/marketing?") &&
            new URLSearchParams(url.hash.split("?")[1]).get("agency") === agency,
        );
        await p.locator(".result-scope").waitFor();
        assert.equal(await p.getByRole("dialog").count(), 0);
      }
    await go(p, "crm");
    await p.getByRole("tab", { name: /Aluguéis.*177/ }).click();
    await p.getByRole("button", { name: /Retornos atrasados.*13/ }).click();
    await snap("funil");
    await p
      .getByRole("button", { name: /Expandir Visita, 3 atendimentos/ })
      .first()
      .click();
    await p.locator("#atendimento-stage-title").waitFor();
    await snap("visita");
    await go(p, "morar");
    await p.locator(".campaign-tile").first().waitFor();
    await p
      .getByRole("button", { name: /Criar campanha/ })
      .filter({ visible: true })
      .first()
      .click();
    const editor = p.getByRole("dialog").last();
    await editor.locator('input[name="name"]').fill("Campanha sintética no navegador");
    const next = editor.getByRole("button", { name: /Continuar/ }).last();
    await next.click();
    await editor.locator('input[name="websiteUrl"]').waitFor();
    assert.ok(await editor.getByRole("heading", { name: /Criar campanha/ }).isVisible());
    assert.equal(await editor.locator(".studio-step:visible").count(), 5);
    await snap("editor");
    await p.keyboard.press("Escape");
  });
}
