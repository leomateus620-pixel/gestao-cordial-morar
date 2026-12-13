const { install } = require("./contact-transport.cjs");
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
const btn = (p, name) => p.getByRole("button", { name, exact: true }).first();
const submit = (p) => p.locator("form.att-form button[type=submit]");
const note = (p) => p.locator('[data-contact-field="summary"]');
const panel = (p) => p.locator(".contact-check");
const src = "atendimentos?modo=funil&periodo=personalizado&inicio=2026-12-01&fim=2026-12-12";
const summary = "Pediu opções com duas vagas e varanda.";
const broker = "00000000-0000-4000-8000-000000000002";
async function start(t, width = 1363, flags = {}) {
  const p = await open(
    b,
    width,
    width === 360 ? 800 : 936,
    false,
    flags.video
      ? {
          recordVideo: { dir: output + "/videos", size: { width: 1362, height: 936 } },
        }
      : {},
  );
  const db = await install(p, t, flags);
  p.on("pageerror", (err) => db.errors.push(err.message));
  t.after(async () => {
    if (!t.passed || db.errors.length) {
      console.error({
        requests: db.requests,
        errors: db.errors,
        text: (await p.locator("body").innerText()).slice(-1200),
      });
      await p.screenshot({ path: output + "/case" + width + ".png" });
    }
    await p.context().close();
    assert.deepEqual(db.errors, []);
  });
  await go(p, src, "scenario=contact&role=secretaria");
  if (flags.video) await p.waitForTimeout(750);
  await btn(p, "Novo atendimento").click();
  if (flags.video) await p.waitForTimeout(760);
  const form = p.locator("form.att-form");
  await form.getByLabel("Nome do contato").fill("Pessoa de teste");
  await form.getByLabel(/Corretor responsável/).selectOption(broker);
  await form.getByLabel("Telefone", { exact: true }).fill("+55 (55) 99901-0203");
  return { p, db, form };
}
test("Retorno fora do filtro • grava no ID de julho e abre a entrada pela notificação", async (t) => {
  const video = !!process.env.OP_VIDEO;
  const { p, db, form } = await start(t, 1363, { video });
  const hold = async (ms = 950) => {
    if (video) await p.waitForTimeout(ms);
  };
  await panel(p).getByText("Já existe um atendimento").waitFor();
  assert.match(await panel(p).innerText(), /Responsável.*Proposta/);
  assert.equal(await panel(p).getByRole("link").getAttribute("href"), "/atendimentos?id=" + db.id);
  assert.equal(await submit(p).innerText(), "Registrar novo contato");
  await hold(1300);
  await note(p).fill(summary);
  await form.locator("[data-contact-field=requests]").fill("Próximo ao centro");
  await p.screenshot({ path: output + "/registro.png" });
  await hold(1500);
  await submit(p).click();
  await btn(p, "Abrir atendimento").waitFor();
  await hold();
  await btn(p, "Abrir atendimento").click();
  const event = p.locator("li[data-highlight=true]");
  await event.waitFor();
  assert.match(await event.innerText(), /Novo contato/);
  assert.ok((await event.innerText()).includes(summary));
  await p.locator("li[data-highlight=true]:focus").waitFor();
  await p.locator("[data-sonner-toast]").first().waitFor({ state: "detached" });
  await hold(1800);
  await p.screenshot({ path: output + "/timeline.png" });
  await p.keyboard.press("Escape");
  await form.waitFor({ state: "detached" });
  await btn(p, "Notificações").click();
  const action = p.locator("button.notification-primary-action");
  await action.waitFor();
  await hold(1250);
  await action.click();
  await event.waitFor();
  assert.ok(p.url().includes(db.id));
  assert.ok(p.url().includes("inicio=2026-12-01"));
  assert.ok(p.url().includes("contato="));
  const [a] = await db.read();
  assert.equal(a.pipelineStage, "proposta");
  assert.equal(a.historicoInicial, "Entrada original");
  assert.equal(a.totalNovosContatos, 1);
  assert.equal(db.requests.filter((i) => i === "record").length, 1);
  if (video) {
    await hold(1550);
    const recording = p.video();
    await p.close();
    await recording.saveAs(output + "/videos/novo-contato.webm");
  }
});

async function fillAndSave(p) {
  await note(p).fill(summary);
  const el = submit(p);
  if (p.viewportSize().width === 360) await el.tap();
  else await el.click();
}
async function completed(p, db) {
  await btn(p, "Abrir atendimento").waitFor();
  const history = await db.history(db.id);
  assert.equal(history.filter((e) => e.eventType === "customer_recontact").length, 1);
  const { emails, agenda } = await p.evaluate(() => window.metrics.crm);
  assert.deepEqual([emails, agenda], [0, 0]);
  const rows = await db.read();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].totalNovosContatos, 1);
  return rows[0];
}
test("Celular • consulta indisponível permite retomar, salvar um imóvel e repetir resposta perdida", async (t) => {
  const { p, db, form } = await start(t, 360, { fail: true, lost: true });
  await panel(p)
    .getByText(/Não foi possível conferir/)
    .waitFor();
  assert.ok(await submit(p).isDisabled());
  await btn(p, "Tentar novamente").tap();
  await panel(p).getByText("Já existe um atendimento").waitFor();
  await panel(p).evaluate((n) => n.scrollIntoView({ block: "center" }));
  const assertFormEdges = async () => {
    const { top, bottom, close, submit } = await form.evaluate((el) => {
      const bounds = (s) => el.querySelector(s).getBoundingClientRect();
      return {
        top: bounds("header").y,
        bottom: bounds("footer").bottom,
        close: bounds('button[aria-label="Fechar"]').top,
        submit: bounds("button[type=submit]").bottom,
      };
    });
    assert.ok(
      top >= 0 &&
        close >= 0 &&
        bottom <= p.viewportSize().height + 1 &&
        submit <= p.viewportSize().height,
      JSON.stringify({ top, bottom, close, submit }),
    );
  };
  await assertFormEdges();
  await p.screenshot({ path: output + "/depois-contato-360.png" });
  await btn(form, "Adicionar imóvel").tap();
  await form.getByRole("textbox", { name: "Buscar imóvel no catálogo" }).fill("Horizonte");
  await form.getByRole("button", { name: /^Adicionar Casa Horizonte/ }).tap();
  const primary = form.getByLabel(/Imóvel principal/);
  await primary.selectOption({ index: 1 });
  await note(p).fill(summary);
  const widths = await form.evaluate((n) => [
    n.scrollWidth,
    n.clientWidth,
    n.querySelector(".att-form-scroll").scrollWidth,
    n.querySelector(".att-form-scroll").clientWidth,
  ]);
  assert.ok(widths[0] <= widths[1] + 1 && widths[2] <= widths[3] + 1, JSON.stringify(widths));
  await p.screenshot({ path: output + "/registro-360.png" });
  await p.setViewportSize({ width: 360, height: 428 });
  await p.waitForFunction(
    () => document.documentElement.style.getPropertyValue("--op-visible") === "428px",
  );
  await assertFormEdges();
  await p.setViewportSize({ width: 360, height: 800 });
  await p.waitForFunction(
    () => document.documentElement.style.getPropertyValue("--op-visible") === "800px",
  );
  await Promise.all([
    p.waitForResponse(
      (r) => r.url().endsWith("/qa/contact") && r.request().postDataJSON().action === "record",
    ),
    submit(p).tap(),
  ]);
  await form.getByText("Registrar novo contato", { exact: true }).last().waitFor();
  assert.equal(await note(p).inputValue(), summary);
  await submit(p).tap();
  await completed(p, db);
  assert.equal(db.requests.filter((s) => s === "record").length, 2);
  await btn(p, "Abrir atendimento").tap();
  const event = p.locator("li[data-highlight=true]:focus");
  await event.waitFor();
  assert.match(await event.innerText(), /1462/);
  await p.locator("[data-sonner-toast]").first().waitFor({ state: "detached" });
  const foot = p.locator(".att-detail").getByRole("button", { name: "Editar atendimento" }).last();
  if (await foot.isVisible()) await foot.click({ trial: true });
  await p.screenshot({ path: output + "/historico-360.png" });
});
test("Escolha de um entre dois cards • não sugere nem pré-seleciona o mais recente", async (t) => {
  const { p, db } = await start(t, 1363, { multiple: true });
  const cards = panel(p).locator(".contact-option");
  await cards.nth(1).waitFor();
  assert.equal(await panel(p).locator("[aria-pressed=true]").count(), 0);
  assert.equal(await submit(p).isDisabled(), true);
  await btn(cards.filter({ hasText: "Proposta" }), "Confirmar este atendimento").press("Enter");
  await fillAndSave(p);
  await btn(p, "Abrir atendimento").waitFor();
  const a = await db.read();
  assert.equal(a.length, 2);
  assert.equal(a.find((r) => r.id === db.id).totalNovosContatos, 1);
  assert.equal(a.find((r) => r.id !== db.id).totalNovosContatos, 0);
});
test("Encerrado • histórico sem reabertura, nova negociação exige justificativa", async (t) => {
  const { p, db } = await start(t, 1363, { closed: true });
  await panel(p).getByText("Atendimento encerrado").waitFor();
  assert.ok(await submit(p).isDisabled());
  await btn(panel(p), "Iniciar novo atendimento").click();
  await panel(p).getByLabel("Justificativa").waitFor();
  await btn(panel(p), "Registrar no histórico").click();
  await fillAndSave(p);
  const a = await completed(p, db);
  assert.equal(a.status, "perdido");
});
test("Mudança de finalidade entre consulta e envio • preserva texto e solicita revisão", async (t) => {
  const { p, db, form } = await start(t, 1363, { change: true });
  await fillAndSave(p);
  await panel(p)
    .getByText(/Os dados mudaram desde/)
    .waitFor();
  const review = btn(p, "Conferi os dados e quero criar outro atendimento");
  await review.waitFor();
  assert.ok(await submit(p).isDisabled());
  await review.click();
  await submit(p).filter({ hasText: "Salvar atendimento" }).waitFor();
  assert.equal(await form.getByLabel("Histórico inicial").inputValue(), summary);
  assert.equal((await db.read()).length, 1);
  assert.equal(
    (await db.history(db.id)).filter((e) => e.eventType === "customer_recontact").length,
    0,
  );
});

test("Criação legítima no fluxo de negociação nova não modifica o histórico anterior", async (t) => {
  const { p, form, db } = await start(t, 1363, { closed: true });
  await btn(panel(p), "Iniciar novo atendimento").click();
  await btn(form, "Lead da imobiliária").click();
  await submit(p).click();
  await panel(p)
    .getByText(/Informe uma justificativa/)
    .waitFor();
  assert.ok(!db.requests.includes("record"));
  const reason = panel(p).getByLabel("Justificativa");
  await p.locator("[data-contact-field=reason]:focus").waitFor();
  assert.ok(await reason.evaluate((n) => document.activeElement === n));
  await reason.fill("Busca de outro imóvel após encerramento confirmado");
  await submit(p).click();
  await form.waitFor({ state: "hidden" });
  const rows = await db.read();
  assert.equal(rows.length, 2);
  const created = rows.find((c) => c.id !== db.id);
  assert.equal(created.status, "novo");
  assert.equal(rows.find((c) => c.id === db.id).status, "perdido");
  const origin = (await db.history(created.id)).find((h) => h.eventType === "negotiation_origin");
  assert.equal(origin.metadata.originId, db.id);
  assert.equal(
    (await db.history(db.id)).filter((e) => e.eventType === "customer_recontact").length,
    0,
  );
});
test("Outro corretor mantém o responsável atual até confirmação explícita. Digitação do DDI não perde o DDD 55", async (t) => {
  const { p, form, db } = await start(t, 390);
  const phone = form.getByLabel("Telefone", { exact: true });
  await phone.fill("");
  await phone.pressSequentially("+5555999010203");
  assert.equal((await phone.inputValue()).replace(/\D/g, ""), "55999010203");
  const select = form.getByLabel(/Corretor responsável/);
  await select.selectOption(broker.slice(0, -1) + "3");
  const keep = btn(p, "Usar responsável atual");
  await keep.waitFor();
  assert.ok(await submit(p).isDisabled());
  await keep.tap();
  await note(p).waitFor();
  assert.equal(await select.inputValue(), broker);
  await note(p).fill(summary);
  await submit(p).dblclick();
  const a = await completed(p, db);
  assert.equal(a.corretorId, broker);
  assert.equal(db.requests.filter((s) => s === "record").length, 1);
});
