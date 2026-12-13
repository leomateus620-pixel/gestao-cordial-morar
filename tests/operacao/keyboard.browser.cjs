const { browser, open, go, output } = require("./browser.cjs");
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
let b;
before(async () => {
  b = await browser();
});
after(async () => {
  await b?.close();
});

// Simulate the visible region left above the keyboard. No dependency on a physical keyboard or OS.
for (const width of [360, 390]) {
  for (const area of ["crm", "morar"]) {
    test("Teclado virtual simulado · " + area + " " + width, async (t) => {
      const p = await open(b, width, 800);
      t.after(async () => {
        if (!t.passed)
          await p.screenshot({ path: output + "/teclado-" + area + "-" + width + ".png" });
        await p.context().close();
      });
      await go(p, area);
      const crm = area === "crm";
      const trigger = crm ? /Novo atendimento/ : /Criar campanha/;
      if (crm) await p.getByRole("tab", { name: /Vendas.*368/ }).waitFor();
      else await p.locator(".campaign-tile").first().waitFor();
      await p.getByRole("button", { name: trigger }).filter({ visible: true }).first().tap();
      const scope = p.locator(crm ? ".att-form" : ".op-studio");
      const field = scope
        .locator(crm ? ".att-field input:not([disabled])" : "input[name=name]")
        .first();
      await field.fill("Contato de teste");
      const visual = async (height) => {
        await p.evaluate((height) => {
          Object.defineProperty(window.visualViewport, "height", {
            configurable: true,
            value: height,
          });
          window.visualViewport.dispatchEvent(new Event("resize"));
        }, height);
        await p.waitForFunction(
          (h) => document.documentElement.style.getPropertyValue("--op-visible") === h + "px",
          height,
        );
        await p.waitForTimeout(140);
      };
      for (const h of [416, 316, 800]) {
        await visual(h);
        assert.equal(await p.locator(".bottom-nav-glass:visible").count(), h === 800 ? 1 : 0);
        const footer = scope.locator(crm ? ":scope > footer" : ".studio-footer");
        const body = scope.locator(crm ? ".att-form-scroll" : ".studio-frame");
        const [f, c, x] = await Promise.all([
          footer.boundingBox(),
          body.boundingBox(),
          field.boundingBox(),
        ]);
        const dims = JSON.stringify({ h, f, c, x });
        assert.ok(f.y + f.height <= h + 1 && c.y + c.height <= f.y + 1, dims);
        assert.ok(x.y >= c.y - 1 && x.y + x.height <= c.y + c.height + 1, dims);
        assert.equal(await field.inputValue(), "Contato de teste");
        assert.equal(await field.evaluate((e) => e === document.activeElement), true);
      }
    });
  }
}
