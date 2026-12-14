const { browser, open, go, output, metrics } = require("./browser.cjs");
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
let b;
before(async () => {
  b = await browser();
});
after(async () => {
  await b?.close();
});
const btn = (p, name) => p.getByRole("button", { name }).filter({ visible: true }).first();
const ready = (p) => p.getByRole("tab", { name: /Vendas.*368.*55/ }).waitFor();
const urgent = (p) => btn(p, /Retornos atrasados.*13/);
const move = (p, stage) => p.locator('[data-drop-stage="' + stage + '"]');
const tap = (p, loc) => (p.viewportSize().width <= 820 ? loc.tap() : loc.click());
async function scenario(t, width, params = "", key = "crm", opts = {}) {
  const page = await open(b, width, width === 360 ? 800 : width === 390 ? 844 : 936, false, opts);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text().slice(0, 250));
  });
  t.after(async () => {
    if (!t.passed || errors.length)
      await page.screenshot({
        path: output + "/diagnostico-" + width + "-" + t.name.split(" ")[0] + ".png",
      });
    await page.context().close();
    assert.deepEqual(errors, []);
  });
  await go(page, key, "scenario=audit" + params);
  return page;
}
async function pipeline(p, video = false) {
  const wait = async () => {
    if (video) await p.waitForTimeout(720);
  };
  await ready(p);
  await wait();
  await tap(p, p.getByRole("tab", { name: /Aluguéis.*177.*13/ }));
  await wait();
  await tap(p, urgent(p));
  await wait();
  for (const name of [
    /Selecionar Apresentando solução, 9 atendimentos/,
    /Selecionar Visita, 3 atendimentos/,
    /Selecionar Proposta, 1 atendimento/,
  ])
    await btn(p, name).waitFor({ state: "attached" });
  assert.equal(await p.getByLabel("Filtros aplicados").count(), 0);
  assert.equal(await urgent(p).getAttribute("aria-pressed"), "true");
  const expand = btn(p, /Expandir Visita, 3 atendimentos/);
  await tap(p, expand);
  await p.locator("#atendimento-stage-title").waitFor();
  await wait();
  const cards = p.locator("[data-attendance-card]");
  assert.equal(await cards.count(), 3);
  const first = cards.first();
  assert.equal(await first.getByRole("button", { name: /Regularizar visita/ }).count(), 1);
  const opener = btn(first, /Abrir atendimento de/);
  const id = await opener.getAttribute("id");
  await tap(p, opener);
  const sheet = p.getByRole("dialog");
  await sheet
    .getByText(/histórico individual/)
    .first()
    .waitFor({ state: "attached" });
  await wait();
  await tap(p, btn(sheet, /Regularizar visita/));
  const plan = p.getByRole("dialog", { name: "Agendar visita" });
  await plan.locator("input[type=date]").waitFor();
  await wait();
  await p.keyboard.press("Escape");
  await plan.waitFor({ state: "hidden" });
  await wait();
  await p.keyboard.press("Escape");
  await p.waitForFunction((id) => document.activeElement?.id === id, id);
  await wait();
  assert.equal(await cards.count(), 3);
  await tap(p, btn(p, "Voltar ao funil"));
  await expand.waitFor();
  await wait();
  assert.equal(await urgent(p).getAttribute("aria-pressed"), "true");
  assert.equal(await p.evaluate(() => window.metrics.crm.mutations), 0);
  await tap(p, p.getByRole("tab", { name: /Vendas.*368/ }));
  await btn(p, /Retornos atrasados.*55/).waitFor();
  assert.equal(await btn(p, /Retornos atrasados.*55/).getAttribute("aria-pressed"), "false");
  await tap(p, p.getByRole("tab", { name: /Aluguéis.*177/ }));
  await urgent(p).waitFor();
  assert.equal(await urgent(p).getAttribute("aria-pressed"), "true");
  await tap(p, urgent(p));
  await btn(p, /Selecionar Visita, 7 atendimentos/).waitFor({ state: "attached" });
  assert.equal((await metrics(p)).overflow, 0);
}
for (const w of [1363, 820, 390, 360])
  test("Retornos e posição na trilha · " + w, async (t) => {
    const video = w === 1363 && process.env.OP_VIDEO;
    const p = await scenario(
      t,
      w,
      video ? "&persist&run=video" : "",
      "crm",
      video
        ? {
            reducedMotion: "no-preference",
            recordVideo: { dir: output + "/videos", size: { width: 1362, height: 936 } },
          }
        : {},
    );
    await pipeline(p, !!video);
    if (video) {
      await p.getByRole("tab", { name: /Vendas.*368/ }).click();
      await btn(p, /Retornos atrasados.*55/).click();
      await btn(p, /Selecionar Apresentando solução, 32 atendimentos/).click();
      await p.waitForTimeout(800);
      const column = move(p, "apresentando_solucao");
      const rows = column.locator("[data-attendance-card]");
      const next = await rows.nth(1).getAttribute("data-attendance-card");
      await btn(rows.first(), /Retorno vencido/).click();
      const editor = p.getByRole("dialog", { name: /Criar tarefa de retorno/ });
      await editor.locator("input[type=date]").fill("2026-12-14");
      await editor.locator("input[type=time]").fill("10:45");
      await p.waitForTimeout(1100);
      await btn(editor, "Confirmar").click();
      await btn(p, /Retornos atrasados.*54/).waitFor();
      await p.waitForFunction(
        (id) => document.activeElement?.id === "atendimento-open-" + id,
        next,
      );
      await p.waitForTimeout(1350);
      const recording = p.video();
      await p.close();
      await recording.saveAs(output + "/videos/funil.webm");
    }
  });
for (const width of [1363, 360]) {
  test("Encaminhamentos recentes e cadastro original · " + width, async (t) => {
    const p = await scenario(t, width, "&forwarded&role=corretor");
    const checkOrder = async (rows) => {
      await rows.first().getByText("Davi Moreira", { exact: true }).waitFor();
      await rows.nth(1).getByText("Laura Nunes", { exact: true }).waitFor();
      await rows.first().getByText("Cadastro · 12/08/2026 às 09:35").waitFor();
    };
    const firstStage = move(p, "primeiro_contato");
    const cards = firstStage.locator("[data-attendance-card]");
    await checkOrder(cards);
    assert.equal(await p.evaluate(() => window.metrics.crm.firstOpens), 0);
    await tap(p, btn(cards.first(), /Abrir atendimento de Davi/));
    const detail = p.getByRole("dialog");
    await detail.getByText("Cadastrado em 12/08/2026 às 09:35").waitFor();
    await tap(p, btn(detail, "Fechar atendimento"));
    await detail.waitFor({ state: "hidden" });
    await checkOrder(cards);
    await tap(p, btn(firstStage, "Expandir etapa Primeiro contato"));
    await checkOrder(p.locator(".att-expanded [data-attendance-card]"));
    assert.match(await p.locator("#attendance-stage-sort").innerText(), /Encaminhamento recente/);
    await tap(p, btn(p, "Voltar ao funil"));
    await tap(p, btn(p, "Lista"));
    const rows = p.locator("[data-attendance-row]");
    await checkOrder(rows);
    const sort = p.getByLabel("Ordenar lista de atendimentos");
    await sort.selectOption("criacao");
    assert.doesNotMatch(await rows.first().innerText(), /Davi Moreira/);
    await sort.selectOption("encaminhamento");
    await checkOrder(rows);
    await tap(p, btn(p, "Funil"));
    await tap(p, p.getByRole("tab", { name: /Aluguéis/ }));
    await checkOrder(cards);
    assert.equal((await metrics(p)).overflow, 0);
  });
}

test("Rolagem e foco voltam à coluna e ao recorte corretos", async (t) => {
  const p = await scenario(t, 1363);
  await ready(p);
  const first = move(p, "primeiro_contato");
  const stack = first.locator(".att-stack");
  await stack.evaluate((e) => (e.scrollTop = 925));
  const y = await stack.evaluate((e) => e.scrollTop);
  const opener = first.locator('[id^="atendimento-open-"]').nth(5);
  await opener.focus();
  await p.keyboard.press("Enter");
  await p.locator("[data-attendance-title]").waitFor();
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => document.activeElement?.id.startsWith("atendimento-open"));
  assert.ok(Math.abs((await stack.evaluate((e) => e.scrollTop)) - y) < 3);
  await btn(first, "Expandir etapa Primeiro contato").click();
  await btn(p, "Voltar ao funil").click();
  await stack.waitFor();
  assert.ok(Math.abs((await stack.evaluate((e) => e.scrollTop)) - y) < 3);
  assert.equal((await metrics(p)).lists, 1);
});
async function drag(p, grip, target, cancel = false) {
  const a = await grip.boundingBox(),
    z = await target.boundingBox();
  const time = Date.now();
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await p.mouse.down();
  await p.mouse.move(z.x + z.width / 2, z.y + 132, { steps: 10 });
  await target.locator(".att-drop").waitFor({ state: "attached" });
  if (cancel) await p.keyboard.press("Escape");
  await p.mouse.up();
  return Date.now() - time;
}
test("Arraste cancelado, falha, nova tentativa, histórico e recarga", async (t) => {
  const p = await scenario(t, 1363, "&persist&failMove&run=drag", "crm", {
    reducedMotion: "no-preference",
  });
  await ready(p);
  const src = move(p, "primeiro_contato"),
    dest = move(p, "apresentando_solucao"),
    visit = move(p, "visita");
  const card = src.locator("[data-attendance-card]").first();
  const id = await card.getAttribute("id"),
    grip = card.locator(".att-grip");
  const saved = p.locator("#" + id);
  await drag(p, grip, dest, true);
  assert.equal(await card.getAttribute("id"), id);
  assert.ok(await grip.evaluate((el) => el === document.activeElement));
  await drag(p, grip, visit);
  await p.getByRole("dialog", { name: /Agendar visita para avançar/ }).waitFor();
  await p.keyboard.press("Escape");
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(await card.getAttribute("id"), id);
  await drag(p, grip, dest);
  await p
    .getByText(/Falha sintética no servidor/)
    .first()
    .waitFor();
  assert.equal(await card.getAttribute("id"), id);
  assert.equal(await p.getByRole("dialog").count(), 0);
  await p.waitForFunction(() => window.metrics.crm.lists === 2);
  const total = await drag(p, grip, dest);
  t.diagnostic("Ponteiro até soltar (10 posições) " + total + " ms");
  await dest.locator("#" + id).waitFor();
  assert.equal(await p.getByRole("dialog").count(), 0);
  assert.equal(await p.evaluate(() => window.metrics.crm.mutations), 1);
  assert.equal((await metrics(p)).lists, 2);
  await p.reload();
  await ready(p);
  await dest.locator("#" + id).waitFor();
  await btn(p, /Selecionar Primeiro contato, 150/).waitFor({ state: "attached" });
  await btn(p, /Selecionar Apresentando solução, 185/).waitFor({ state: "attached" });
  await btn(saved, /Abrir atendimento/).click();
  await p
    .getByText("Mudança de etapa confirmada no ambiente isolado")
    .waitFor({ state: "attached" });
});
test("Agenda exige confirmação e mantém a visita após recarregar", async (t) => {
  const p = await scenario(t, 1363, "&persist&run=visita");
  await ready(p);
  const visit = move(p, "visita");
  const card = visit.locator('[data-attendance-card]:has(.att-next[data-kind="late"])').first(),
    id = await card.getAttribute("id");
  await btn(card, "Regularizar visita").click();
  const dialog = p.getByRole("dialog", { name: "Agendar visita" });
  await dialog.locator("input[type=date]").fill("2030-02-12");
  await dialog.locator("input[type=time]").fill("13:45");
  await dialog.locator("[type=submit]").click();
  await dialog.waitFor({ state: "hidden" });
  await p.reload();
  await p.getByRole("tab", { name: /Vendas.*368.*54/ }).waitFor();
  await p.locator("#" + id + ' a[href^="/agenda?"]').waitFor({ state: "attached" });
  await btn(p.locator("#" + id), /Abrir atendimento/).click();
  await p.getByText("Compromisso sintético confirmado na Agenda").waitFor({ state: "attached" });
});
test("Perfil de consulta e filtro combinado", async (t) => {
  const p = await scenario(t, 1363, "&role=atendimentos_viewer");
  await ready(p);
  assert.equal(await btn(p, "Novo atendimento").count(), 0);
  assert.equal(await p.locator(".att-grip").count(), 0);
  await p.getByRole("tab", { name: /Aluguéis/ }).click();
  await urgent(p).click();
  await p
    .getByRole("textbox", { name: /Buscar atendimento/ })
    .filter({ visible: true })
    .fill("Camila");
  await btn(p, /Selecionar Visita, 1 atendimento/).waitFor({ state: "attached" });
  await btn(p, /Abrir atendimento de Camila/).click();
  assert.equal(await btn(p, "Editar atendimento").count(), 0);
  assert.equal(await p.evaluate(() => window.metrics.crm.firstOpens), 0);
});
test("Carga lenta usa espaços reservados e nunca exibe zero provisório", async (t) => {
  const p = await scenario(t, 360, "&state=loading");
  await p.locator(".att-skeleton").waitFor();
  assert.doesNotMatch(await p.locator(".att-top").innerText(), /\d/);
  await ready(p);
  assert.equal((await metrics(p)).overflow, 0);
});
module.exports = { pipeline };

test("Marca do link direto e seleção do cabeçalho compartilham o mesmo recorte", async (t) => {
  const p = await scenario(t, 1363, "", "atendimentos?modo=funil&imobiliaria=cordial");
  const brand = (id) =>
    p
      .locator('header button[data-brand="' + id + '"]')
      .filter({ visible: true })
      .first();
  await p.locator(".att-brand").getByText("Cordial").waitFor();
  assert.equal(await brand("cordial").getAttribute("aria-pressed"), "true");
  await brand("morar").click();
  await p.locator(".att-brand").getByText("Morar").waitFor();
  assert.match(p.url(), /imobiliaria=morar/);
  await p.goBack();
  await p.locator(".att-brand").getByText("Cordial").waitFor();
  await brand("todas").click();
  await ready(p);
  assert.equal(await p.locator(".att-brand").count(), 0);
});

for (const width of [1363, 360]) {
  test("Resolver pendência mantém recorte e foca o próximo cliente " + width, async (t) => {
    const p = await scenario(t, width, "&persist&run=return-" + width);
    await ready(p);
    await tap(p, btn(p, /Retornos atrasados.*55/));
    await tap(p, btn(p, /Selecionar Apresentando solução, 32 atendimentos/));
    const column = move(p, "apresentando_solucao");
    const rows = column.locator("[data-attendance-card]");
    const id = await rows.first().getAttribute("id");
    const next = await rows.nth(1).getAttribute("data-attendance-card");
    const action = rows.first().getByRole("button", { name: /Retorno vencido/ });
    await tap(p, action);
    const editor = p.getByRole("dialog", { name: /Criar tarefa de retorno/ });
    await editor.waitFor();
    assert.equal(await editor.locator("input[type=date]").inputValue(), "");
    await p.keyboard.press("Escape");
    await editor.waitFor({ state: "hidden" });
    await p.waitForFunction(() => document.activeElement?.matches(".att-next"));
    await tap(p, action);
    await editor.locator("input[type=date]").fill("2030-03-19");
    await editor.locator("input[type=time]").fill("10:45");
    await tap(p, btn(editor, "Confirmar"));
    await editor.waitFor({ state: "hidden" });
    await btn(p, /Retornos atrasados.*54/).waitFor();
    await p.waitForFunction((id) => document.activeElement?.id === "atendimento-open-" + id, next);
    assert.equal(await btn(p, /Retornos atrasados.*54/).getAttribute("aria-pressed"), "true");
    assert.equal(await p.locator("#" + id).count(), 0);
    assert.equal((await metrics(p)).lists, 1);
    assert.equal(await p.evaluate(() => window.metrics.crm.mutations), 1);
    if (width <= 390)
      assert.equal(
        await p.evaluate(() => {
          const last = document.querySelector(".app-shell-content").getBoundingClientRect();
          const nav = document.querySelector(".bottom-nav-glass").getBoundingClientRect();
          const focus = document.activeElement.getBoundingClientRect();
          return last.bottom <= nav.top + 1 && focus.top >= 0 && focus.bottom <= nav.top;
        }),
        true,
      );
    await p.reload();
    await btn(p, /Retornos atrasados.*54/).waitFor();
    assert.equal(await p.locator("#" + id).count(), 0);
  });
}
test("Resumo, lista, fila e perdido continuam acessíveis por teclado", async (t) => {
  const p = await scenario(t, 1363);
  await ready(p);
  await btn(p, "Lista").press("Enter");
  await p.locator("table [data-attendance-row]").first().waitFor();
  await btn(p, "Resumo").press("Space");
  await p.locator(".att-insights").waitFor();
  assert.equal(await p.locator(".att-index").count(), 0);
  await btn(p, /Expandir Perdido, 60/).press("Enter");
  await p.locator("#atendimento-stage-title").waitFor();
  await btn(p, /Voltar/).press("Enter");
  await p.locator(".att-insights").waitFor();
  await btn(p, "Resumo").click();
  await btn(p, /Selecionar Fila de espera/).press("Enter");
  await p.waitForURL((url) => url.hash.includes("em_espera"));
  assert.equal((await metrics(p)).overflow, 0);
});
