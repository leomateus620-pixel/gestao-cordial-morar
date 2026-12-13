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
const visible = (loc) => loc.filter({ visible: true }).first();
const btn = (p, name) => visible(p.getByRole("button", { name }));
const nav = (p) => p.locator('[aria-label="Áreas do marketing"]');
const mark = (p, name) => visible(p.locator('header [data-brand="' + name + '"]'));
const move = (p, l) => (p.viewportSize().width <= 820 ? l.tap() : l.click());
const normalize = (s) => s.replace(/\s+/g, " ").trim();
const text = async (loc) => normalize(await loc.innerText());
const query = (p) => new URLSearchParams(new URL(p.url()).hash.split("?")[1]);
async function scenario(t, key = "combined", width = 1363, params = "", video = false) {
  const p = await open(
    b,
    width,
    width === 360 ? 800 : width === 390 ? 844 : 936,
    false,
    video
      ? {
          reducedMotion: "no-preference",
          recordVideo: { dir: output + "/videos", size: { width: 1362, height: 936 } },
        }
      : {},
  );
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  p.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text().slice(0, 260));
  });
  t.after(async () => {
    if (!p.isClosed() && (!t.passed || errors.length))
      await p.screenshot({ path: output + "/mkt-" + t.name.split(" ")[0] + "-" + width + ".png" });
    await p.context().close();
    assert.deepEqual(errors, []);
  });
  await go(p, key, "scenario=audit" + params);
  return p;
}
async function scope(p, n) {
  await p
    .locator(".result-scope b")
    .filter({ hasText: new RegExp("^" + n + " campanhas$") })
    .waitFor();
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
}
async function kpis(p, expected) {
  const actual = await p.locator(".result-stat strong").allTextContents();
  assert.deepEqual(actual.map(normalize), expected);
}
const december = ["R$ 854,28", "67", "R$ 5,69", "3 de 46"];
const spend = (p) => p.locator("[data-metric=spend] strong");
for (const width of [1363, 390, 360]) {
  test("Investigar um resultado e retornar " + width, async (t) => {
    const video = width === 1363 && process.env.OP_VIDEO;
    const p = await scenario(t, "gap", width, "", !!video);
    const wait = async () => {
      if (video) await p.waitForTimeout(960);
    };
    await scope(p, 42);
    await kpis(p, ["R$ 1.423,86", "125", "R$ 11,39", "2 de 42"]);
    await wait();
    await move(p, p.locator("[data-metric=leads]"));
    await wait();
    const graph = p.locator(".result-plot");
    assert.match(await text(p.locator(".result-chart footer")), /41 de 42.*Anterior · 42 de 42/);
    await move(p, btn(p, /Ver datas ausentes/));
    await wait();
    await move(p, btn(p, /24 nov. 2026/));
    await wait();
    assert.match(await graph.getAttribute("aria-valuetext"), /24 nov.*Sem observação/);
    assert.ok(await btn(p, /Ver campanhas/).isDisabled());
    if (width > 1000) {
      await graph.press("ArrowRight");
      await wait();
      await graph.press("Enter");
    } else {
      await move(p, btn(p, /Próximo ponto/));
      await move(p, btn(p, /Ver campanhas/));
    }
    await p.locator(".campaign-tile").first().waitFor();
    await wait();
    assert.equal(query(p).get("since"), "2026-11-25");
    assert.equal(query(p).get("until"), "2026-11-25");
    assert.equal(query(p).get("observed"), "yes");
    const campaign = p.locator(".campaign-tile h3 button").first();
    await move(p, campaign);
    await p.getByRole("dialog").waitFor();
    await wait();
    await p.keyboard.press("Escape");
    await p.getByRole("dialog").waitFor({ state: "hidden" });
    await p.waitForFunction(() => document.activeElement.matches(".campaign-tile h3 button"));
    await wait();
    await move(p, btn(p, /Voltar ao gráfico/));
    await scope(p, 42);
    assert.match(await graph.getAttribute("aria-valuetext"), /25 nov.*Leads reportados/);
    await wait();
    assert.equal(await graph.evaluate((e) => document.activeElement === e), true);
    await move(p, btn(p, /Ver tabela/));
    await p.getByRole("region", { name: /Valores do gráfico/ }).waitFor();
    assert.equal(await p.locator(".result-table tbody tr").count(), 42);
    assert.match(await text(p.locator(".result-table tbody tr").nth(23)), /Sem observação/);
    await wait();
    if (video) {
      const rec = p.video();
      await p.close();
      await rec.saveAs(output + "/videos/investigacao.webm");
    }
  });
}
test("Dezembro com filtros e ordenação antes da paginação", async (t) => {
  const p = await scenario(t);
  await scope(p, 46);
  await kpis(p, december);
  const snapshot = await text(p.locator(".result-chart"));
  assert.equal(await p.locator(".campaign-tile").count(), 3);
  await p.locator(".result-sources summary").click();
  const origin = await text(p.locator(".result-sources"));
  assert.match(origin, /Google Ads.*44,51 conversões.*R\$ 473,05.*R\$ 10,63/);
  assert.match(origin, /Meta Ads.*67 leads reportados.*R\$ 381,23.*R\$ 5,69/);
  await btn(p, /Ver todas/).click();
  await p.locator(".campaign-tile").nth(24).waitFor();
  const page1 = await p.locator(".campaign-tile h3 button").allTextContents();
  await btn(p, /Próxima página de campanhas/).click();
  await p
    .getByText(/página 2/)
    .first()
    .waitFor();
  const page2 = await p.locator(".campaign-tile h3 button").allTextContents();
  assert.equal(new Set([...page1, ...page2]).size, 46);
  await nav(p).getByText("Visão geral").click();
  await scope(p, 46);
  await kpis(p, december);
  assert.equal(await text(p.locator(".result-chart")), snapshot);
  await btn(p, /Opções de Marketing/).click();
  await p.getByLabel("Ordenação das campanhas").click();
  await p.getByRole("option", { name: "Maior investimento" }).click();
  await btn(p, "Concluir").click();
  await scope(p, 46);
  await kpis(p, december);
  assert.match(await text(p.locator(".campaign-tile").first()), /Google Ads/);
  await p.locator('[data-metric="active"]').click();
  await p.locator(".campaign-tile").first().waitFor();
  assert.equal(await p.locator(".campaign-tile").count(), 3);
  assert.equal(query(p).get("status"), "Ativa");
});
test("Canais e marcas isolados sem reaproveitar totais", async (t) => {
  const p = await scenario(t);
  await scope(p, 46);
  await btn(p, /Meta Ads/).click();
  await scope(p, 42);
  await kpis(p, ["R$ 381,23", "67", "R$ 5,69", "2 de 42"]);
  await btn(p, /Google Ads/).click();
  await scope(p, 4);
  await kpis(p, ["R$ 473,05", "44,51", "R$ 10,63", "1 de 4"]);
  await p.getByLabel("Segunda métrica do gráfico").selectOption("clicks");
  await p
    .locator(".result-plot text[orientation=right]")
    .filter({ hasText: /^120$/ })
    .first()
    .waitFor();
  await btn(p, "Semana").click();
  assert.equal(await p.locator(".result-plot").getAttribute("aria-valuemax"), "2");
  await btn(p, "Mês").click();
  assert.match(await text(p.locator(".result-point")), /778/);
  await nav(p).getByText("Campanhas").click();
  await p.locator(".campaign-tile").nth(3).waitFor();
  await p.locator(".campaign-tile h3 button").first().click();
  await p.getByLabel("Detalhes da campanha Google").waitFor();
  await p
    .getByLabel("Detalhes da campanha Google")
    .getByRole("button", { name: /Campanhas/ })
    .click();
  await p.locator(".campaign-tile").first().waitFor();
  await nav(p).getByText("Visão geral").click();
  await scope(p, 4);
  await mark(p, "morar").click();
  await scope(p, 0);
  await btn(p, /Meta Ads/).click();
  await scope(p, 2);
  assert.doesNotMatch(await text(p.locator(".result-stats")), /R\$/);
  await mark(p, "todas").click();
  await scope(p, 44);
  await btn(p, /Meta Ads/).click();
  await scope(p, 48);
  await btn(p, /Google Ads/).click();
  await scope(p, 4);
  await mark(p, "cordial").click();
  await scope(p, 4);
  await btn(p, /Google Ads/).click();
  await scope(p, 46);
  await nav(p).getByText("Relatórios").click();
  await p.locator(".result-table").waitFor();
  await kpis(p, december);
});
for (const width of [1363, 360]) {
  test("Intervalo digitado, competência e histórico " + width, async (t) => {
    const p = await scenario(t, "combined", width);
    await scope(p, 46);
    await move(p, btn(p, /Meta Ads/));
    await scope(p, 42);
    const comparison = p.getByLabel("Regra de comparação");
    await comparison.selectOption("month");
    await p.getByText(/Mesmos dias do mês anterior · 01–12 nov/).waitFor();
    const pop = () => move(p, btn(p, /Período:/));
    await pop();
    await p.getByLabel("Desde", { exact: true }).fill("2026-11-01");
    await p.getByLabel("Até", { exact: true }).fill("2026-12-02");
    await move(p, btn(p, /Aplicar intervalo/));
    await scope(p, 42);
    await kpis(p, ["R$ 1.121,21", "75", "R$ 14,95", "2 de 42"]);
    assert.match(await text(p.locator(".result-chart footer")), /31 de 32/);
    assert.equal(await comparison.inputValue(), "month");
    await pop();
    await p.getByLabel("Mês e ano").fill("2026-12");
    await move(p, btn(p, /Usar mês selecionado/));
    await scope(p, 42);
    assert.equal(await comparison.inputValue(), "month");
    assert.equal(await text(spend(p)), "R$ 381,23");
    await comparison.selectOption("off");
    await p.getByText("Sem comparação", { exact: true }).first().waitFor({ state: "attached" });
    await scope(p, 42);
    assert.equal(await p.locator('[data-mark="before"]').count(), 0);
    await pop();
    await move(p, btn(p, /Todo o período disponível/));
    await p.getByText("Desde a primeira observação").waitFor();
    await scope(p, 42);
    assert.equal(query(p).get("history"), "all");
    await pop();
    await move(p, btn(p, /^Ontem$/));
    await scope(p, 42);
    assert.equal(query(p).get("since"), "2026-12-11");
    assert.equal(query(p).get("until"), "2026-12-11");
  });
}
test("Financeiro restrito inclusive tabela, gráfico e detalhes", async (t) => {
  const p = await scenario(t, "combined", 1363, "&role=secretaria");
  await scope(p, 46);
  assert.doesNotMatch(await text(p.locator(".marketing-workspace")), /R\$|CPL|Investimento/);
  await btn(p, /Ver tabela/).click();
  assert.doesNotMatch(await text(p.locator(".result-table")), /R\$/);
  await p.locator(".campaign-tile h3 button").first().click();
  await p.getByRole("dialog").waitFor();
  assert.doesNotMatch(await text(p.getByRole("dialog")), /R\$|CPL|Investimento/);
});
test("Revogação financeira limpa o cache do resumo e dos relatórios sem trocar de usuário", async (t) => {
  const p = await scenario(t, "combined");
  await scope(p, 46);
  await kpis(p, december);
  await nav(p).getByText("Relatórios").click();
  await btn(p, /Revisar escopo/).click();
  await p.getByText(/Inclui valores financeiros autorizados/).waitFor();
  const stored = await p.evaluate(() => window.cachedSpendScopes());
  for (const key of ["campaigns", "reports", "report-preview"]) assert.ok(stored.includes(key));
  await p.evaluate(() => window.changeGrant(false));
  await p
    .getByText(/Acesso financeiro restrito/)
    .first()
    .waitFor();
  // A grant change discards the previous sensitive preview. Open a fresh one.
  await btn(p, /Revisar escopo/).click();
  await p
    .getByText(/Sem valores financeiros/)
    .first()
    .waitFor();
  await scope(p, 46);
  assert.doesNotMatch(await text(p.locator(".marketing-workspace")), /R\$|CPL|Investimento/);
  assert.deepEqual(await p.evaluate(() => window.cachedSpendScopes()), []);
  await p.evaluate(() => window.changeGrant(true));
  await p
    .locator(".result-stats")
    .getByText(/Investimento/)
    .first()
    .waitFor();
  await btn(p, /Revisar escopo/).click();
  await p.getByText(/Inclui valores financeiros autorizados/).waitFor();
  await kpis(p, december);
});
test("Concorrência de consultas e histórico do navegador", async (t) => {
  const p = await scenario(t, "combined", 1363, "&slow=1");
  await mark(p, "morar").click();
  await scope(p, 2);
  await p.waitForTimeout(1020);
  await scope(p, 2);
  assert.equal(query(p).get("agency"), "morar");
  await mark(p, "cordial").click();
  await scope(p, 46);
  await kpis(p, december);
  await p.goBack();
  await scope(p, 2);
  assert.equal(await mark(p, "morar").getAttribute("aria-pressed"), "true");
});
test("Cobertura parcial não vira zero", async (t) => {
  const p = await scenario(t, "combined", 1363, "&partial=1");
  await scope(p, 46);
  assert.match(await text(p.locator(".result-stats")), /Subtotal/);
  assert.match(await text(p.locator(".result-sources")), /Google Ads.*parcial/);
});

test("Datas da comparação e espaço reservado às tendências", async (t) => {
  const p = await scenario(t);
  await scope(p, 46);
  await p
    .getByText(/Anterior · 1 dia sem dados/)
    .first()
    .waitFor();
  await btn(p, /Ver datas ausentes/).click();
  assert.match(await text(p.locator(".result-missing")), /Período anterior.*24 nov. 2026/);
  assert.match(
    await text(p.locator(".result-chart footer")),
    /Atual · 12 de 12.*Anterior · 11 de 12/,
  );
  for (const width of [1440, 1363, 1280, 1100, 820, 390, 360, 320]) {
    await p.setViewportSize({ width, height: 800 });
    await p.evaluate(() => document.fonts.ready);
    const errors = await p.locator(".result-stat").evaluateAll((items) =>
      items.flatMap((item) => {
        const a = item.querySelector(".result-foot")?.getBoundingClientRect();
        const b = item.querySelector(".result-spark,.result-stack")?.getBoundingClientRect();
        return (b && a && a.right > b.left + 1) || item.scrollWidth > item.clientWidth + 1
          ? [item.dataset.metric]
          : [];
      }),
    );
    assert.deepEqual(errors, [], String(width));
  }
});
