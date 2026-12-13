const { browser, open, go, metrics, output } = require("./browser.cjs");
const fs = require("node:fs");
const { performance } = require("node:perf_hooks");
const assert = require("node:assert/strict");
// Wait for a paint after data is visible, independent of the loading placeholder timing.
const painted = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))),
      ),
  );
async function visitDrop(p) {
  const grip = p.locator('.att-grip, [title="Arrastar para Visita (abre agendamento)"]').first();
  const stage = p.locator('[data-drop-stage="visita"],[data-visit-drop-zone]').first();
  const a = await grip.boundingBox(),
    z = await stage.boundingBox();
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  const start = performance.now();
  await p.mouse.down();
  await p.mouse.move(z.x + z.width / 2, z.y + 132, { steps: 10 });
  await p.mouse.up();
  const dialog = p.getByRole("dialog").first();
  await dialog.waitFor();
  await painted(p);
  const elapsed = Math.round(performance.now() - start);
  await p.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  return elapsed;
}
async function run() {
  const b = await browser(),
    rows = [];
  try {
    for (let i = 0; i <= Number(process.env.OP_RUNS || 5); i++) {
      const p = await open(b);
      await go(p, "crm");
      const tab = p.getByRole("tab", { name: /Aluguéis.*177/ });
      await tab.waitFor();
      await p.locator("[data-attendance-card]").first().waitFor();
      await painted(p);
      const crm = await metrics(p);
      const drag = await visitDrop(p);
      const t = performance.now();
      await tab.click();
      const filter = p.getByRole("button", { name: /Retornos atrasados.*13/ });
      await filter.click();
      await p
        .getByRole("button", { name: /Expandir Visita, 3 atendimentos/ })
        .first()
        .waitFor({ state: "attached" });
      await painted(p);
      const filtered = Math.round(performance.now() - t);
      const after = await metrics(p);
      await p.context().close();
      const panel = await open(b);
      await go(panel, "combined");
      await panel.getByText("Evolução dos resultados", { exact: true }).waitFor();
      await painted(panel);
      const marketing = await metrics(panel);
      const targets = await panel.locator("header button").evaluateAll((els) =>
        els
          .filter((e) => e.offsetWidth && ["Todas", "Cordial", "Morar"].includes(e.innerText))
          .map((e) => {
            const { x, y, width: w, height: h } = e.getBoundingClientRect();
            return {
              name: e.innerText,
              cut: e.scrollWidth > e.clientWidth,
              hits: [3, w / 2, w - 3].map((dx) =>
                e.contains(document.elementFromPoint(x + dx, y + h / 2)),
              ),
            };
          }),
      );
      const row = { crm, drag, filtered, after, marketing, targets };
      if (i) rows.push(row);
      console.log(JSON.stringify(row));
      if (!process.argv[2].startsWith("antes")) {
        assert.equal(targets.length, 3);
        assert.ok(targets.every((t) => !t.cut && t.hits.every(Boolean)));
        assert.equal(after.lists, 1);
      }
      await panel.context().close();
    }
    fs.writeFileSync(
      output + "/medidas-" + process.argv[2] + ".json",
      JSON.stringify(rows, null, 2),
    );
  } finally {
    await b.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
