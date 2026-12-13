const { browser, open, go, sizes, output } = require("./browser.cjs");
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
let b;
before(async () => {
  b = await browser();
});
after(async () => {
  await b?.close();
});
const visible = (p, selector) => p.locator(selector).filter({ visible: true });
const checks = [...sizes, [1090, 749, false, 1.25], [682, 468, false, 2]];
for (const [width, height, closed, scale] of checks) {
  test(
    "Cabeçalho " + width + (closed ? " recolhida" : " aberta") + (scale ? " · " + scale + "x" : ""),
    async (t) => {
      const p = await open(b, width, height, !!closed, {
        deviceScaleFactor: scale || 1,
        reducedMotion: width === 1440 ? "no-preference" : "reduce",
      });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("console", (e) => {
        if (e.type() === "error") errors.push(e.text().slice(0, 240));
      });
      t.after(async () => {
        if (!t.passed || errors.length)
          await p.screenshot({ path: output + "/header-" + width + ".png" });
        await p.context().close();
        assert.deepEqual(errors, []);
      });
      await go(p, "combined");
      await p.locator(".result-scope").waitFor();
      const brands = visible(p, "header button[data-brand]");
      assert.equal(await brands.count(), 3);
      const nav = p.locator('[aria-label="Áreas do marketing"]');
      const center = () =>
        nav.evaluate((el) => {
          const box = el.getBoundingClientRect(),
            parent = el.closest(".marketing-workspace").getBoundingClientRect();
          return Math.abs(box.x + box.width / 2 - parent.x - parent.width / 2);
        });
      assert.ok((await center()) < 1);
      for (const position of ["left", "center", "right"]) {
        for (const brand of ["morar", "todas", "cordial"]) {
          const target = visible(p, 'header button[data-brand="' + brand + '"]');
          await target.scrollIntoViewIfNeeded();
          const box = await target.boundingBox();
          assert.equal(
            await target.evaluate(
              (e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight,
            ),
            true,
          );
          const offset =
            position === "left" ? 3 : position === "center" ? box.width / 2 : box.width - 3;
          const point = [box.x + offset, box.y + box.height / 2];
          assert.equal(
            await target.evaluate(
              (e, point) => e.contains(document.elementFromPoint(...point)),
              point,
            ),
            true,
          );
          if (width < 1000) await p.touchscreen.tap(...point);
          else await p.mouse.click(...point);
          await p.waitForURL(
            (url) =>
              url.hash.startsWith("#/marketing?") &&
              new URLSearchParams(url.hash.split("?")[1]).get("agency") === brand,
          );
          await p.waitForFunction(
            (brand) =>
              [...document.querySelectorAll("header [data-brand]")].some(
                (e) =>
                  e.offsetWidth &&
                  e.dataset.brand === brand &&
                  e.getAttribute("aria-pressed") === "true",
              ),
            brand,
          );
          await p.locator(".result-scope").waitFor();
          assert.equal(await p.getByRole("dialog").count(), 0);
          if (width >= 1000)
            assert.equal(await target.evaluate((e) => e === document.activeElement), true);
          assert.equal(
            await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            true,
          );
        }
      }
      const bot = visible(p, 'button[aria-label="Abrir Cordial Bot"]');
      await bot.first().click();
      await p.getByRole("dialog", { name: "Escolha um assistente" }).waitFor();
      assert.equal(await p.getByRole("dialog", { name: /Agenda/ }).count(), 0);
      assert.equal(await p.locator('input[aria-label="Pergunte ao Cordial Bot"]').count(), 0);
      await p.keyboard.press("Escape");
      await p.getByRole("dialog").waitFor({ state: "hidden" });
      await p.keyboard.press("Control+k");
      assert.equal(
        await p.evaluate(() => document.activeElement.getAttribute("aria-label")),
        "Buscar campanha no Marketing",
      );
      await nav.getByRole("button", { name: "Campanhas" }).click();
      await p.locator(".campaign-tile").first().waitFor();
      assert.ok((await center()) < 1);
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
      for (const label of ["Relatórios", "Carteira", "Visão geral"]) {
        const tab = nav.getByRole("button", { name: label });
        await tab.focus();
        await p.keyboard.press("Enter");
        await p.waitForFunction(
          (label) =>
            document.querySelector('[aria-label="Áreas do marketing"] [aria-current="page"]')
              ?.textContent === label,
          label,
        );
        assert.ok(
          await tab.evaluate((e) => {
            const parent = e.parentElement.getBoundingClientRect(),
              box = e.getBoundingClientRect();
            return box.left >= parent.left - 1 && box.right <= parent.right + 1;
          }),
        );
      }
    },
  );
}
