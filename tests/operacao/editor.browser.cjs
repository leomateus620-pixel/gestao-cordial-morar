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
const act = (p, l) => (p.viewportSize().width < 960 ? l.tap() : l.click());
const text = async (loc) => (await loc.innerText()).replace(/\s+/g, " ").trim();
const count = (p, key) => p.evaluate((k) => Number(sessionStorage.getItem("qa_" + k) ?? 0), key);
const field = (p, key) => p.locator('[name="' + key + '"]');
const dialog = (p) => p.locator(".op-studio");
const status = (p) => dialog(p).locator(".studio-header");
const step = (p, i) => dialog(p).locator(".studio-step").nth(i);
const next = async (p, i) => {
  await act(p, btn(dialog(p), /^Continuar$/));
  await dialog(p).locator(".studio-step[aria-current=step]").filter({ hasText: i }).waitFor();
  await fits(p);
};
const close = async (p) => {
  await p.keyboard.press("Escape");
  await dialog(p).waitFor({ state: "hidden" });
};
async function launch(p) {
  await act(p, btn(p, /^Criar (campanha|anúncio)/));
  await dialog(p).waitFor();
  await fits(p);
}
async function fits(p) {
  const check = await dialog(p).evaluate((el) => {
    const content = el.querySelector(".studio-frame"),
      footer = el.querySelector(".studio-footer");
    const boxes = [
      el,
      ...el.querySelectorAll("footer.studio-footer button,button.studio-step"),
    ].filter((b) => b.offsetWidth);
    return {
      clipped: boxes
        .filter((b) => {
          const r = b.getBoundingClientRect();
          return (
            r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1
          );
        })
        .map((el) => el.innerText.slice(0, 50)),
      overflow: [el, content, footer].map((n) => n.scrollWidth - n.clientWidth),
    };
  });
  assert.deepEqual(check, { clipped: [], overflow: [0, 0, 0] });
}
async function scene(t, width, params = "", video = false, key = "morar") {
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
    if (e.type() === "error") errors.push(e.text().slice(0, 200));
  });
  t.after(async () => {
    if (!p.isClosed() && (!t.passed || errors.length))
      await p.screenshot({
        path: output + "/editor-" + t.name.split(" ")[0] + "-" + width + ".png",
      });
    await p.context().close();
    assert.deepEqual(errors, []);
  });
  await go(p, key, "scenario=audit" + params);
  await p.locator(".campaign-tile").first().waitFor();
  return p;
}
const name = "Apartamentos com varanda · Centro";
for (const width of [1363, 390, 360]) {
  test("Indisponível salva e reabre no ponto pendente " + width, async (t) => {
    const p = await scene(t, width);
    await launch(p);
    await p.getByText("Indisponíveis", { exact: true }).waitFor();
    assert.equal(
      await field(p, "connectionId").inputValue(),
      "30000000-0000-4000-8000-000000000001",
    );
    assert.doesNotMatch(await text(dialog(p)), /Selecione uma conexão para salvar/);
    await act(p, p.locator(".studio-notice summary"));
    assert.match(await text(dialog(p)), /ads_management/);
    await close(p);
    assert.equal(await count(p, "saves"), 0);
    await launch(p);
    await field(p, "name").fill(name);
    await act(p, btn(dialog(p), "Salvar rascunho"));
    await status(p)
      .getByText(/Salvo no servidor/)
      .waitFor();
    assert.equal(await count(p, "saves"), 1);
    await close(p);
    await p.reload();
    await act(p, btn(p, new RegExp(name)));
    await field(p, "websiteUrl").waitFor();
    await field(p, "websiteUrl").fill("https://exemplo.invalid");
    await field(p, "housingConfirmed").check();
    await next(p, /Orçamento/);
    await field(p, "budget.amountMinor").fill("39,90");
    await next(p, /Criativo/);
    await field(p, "creative.title").fill("Apartamento com vista");
    await next(p, /Revisão/);
    assert.ok(await btn(dialog(p), /Criar pausado/).isDisabled());
    assert.equal(await count(p, "submits"), 0);
    await close(p);
    await p.waitForFunction(() => document.activeElement?.classList.contains("studio-draft"));
    assert.equal(await count(p, "saves"), 4);
  });
}
test("Falha ao salvar preserva o preenchimento", async (t) => {
  const p = await scene(t, 1363, "&failSave=1");
  await launch(p);
  await field(p, "name").fill(name);
  await btn(dialog(p), "Salvar rascunho").click();
  await status(p)
    .getByText(/Falha ao salvar/)
    .waitFor();
  await p.keyboard.press("Escape");
  await btn(p, "Continuar editando").click();
  assert.equal(await field(p, "name").inputValue(), name);
  await btn(p, "Salvar rascunho").click();
  await status(p)
    .getByText(/Salvo no servidor/)
    .waitFor();
  await close(p);
  await btn(p, new RegExp(name)).waitFor();
  assert.equal(await count(p, "saves"), 2);
});
test("Leitura permite biblioteca e impede upload e envio", async (t) => {
  const p = await scene(t, 1363, "&enabled=1&scopeMissing=1");
  await launch(p);
  await act(p, step(p, 3));
  await btn(p, /Jardins/).waitFor();
  assert.ok(await p.locator("input[type=file]").isDisabled());
  await act(p, step(p, 4));
  assert.ok(await btn(p, /Criar pausado/).isDisabled());
  await close(p);
  assert.equal(await count(p, "saves"), 0);
});
test("Consulta sem orçamento não abre nem lista rascunhos", async (t) => {
  const p = await scene(t, 390, "&role=secretaria");
  assert.equal(await btn(p, /^Criar campanha na Meta/).count(), 0);
  assert.equal(await p.locator(".studio-drafts").count(), 0);
});
test("Contas eliminam vínculos ao trocar a identidade", async (t) => {
  const p = await scene(t, 1363, "&enabled=1&twoConnections=1");
  await launch(p);
  const select = field(p, "connectionId");
  assert.equal(await select.inputValue(), "");
  await select.selectOption({ index: 1 });
  await field(p, "name").fill(name);
  await step(p, 1).click();
  await field(p, "websiteUrl").fill("https://exemplo.invalid");
  await step(p, 3).click();
  await btn(p, /Jardins/).click();
  await field(p, "creative.title").fill("Mantenha o título");
  await step(p, 0).click();
  await select.selectOption({ index: 2 });
  await step(p, 3).click();
  assert.equal(await field(p, "creative.title").inputValue(), "Mantenha o título");
  assert.equal(await p.locator(".studio-post-image img").count(), 0);
  await step(p, 1).click();
  assert.equal(await field(p, "websiteUrl").inputValue(), "");
  await btn(p, "Salvar rascunho").click();
  await status(p)
    .getByText(/Salvo no servidor/)
    .waitFor();
  await close(p);
  const saved = await p.evaluate(() => JSON.parse(sessionStorage.qa_drafts).at(-1));
  assert.equal(saved.page_id, "900000000");
  assert.equal(saved.payload.creative.imageHash, undefined);
  assert.equal(saved.payload.websiteUrl, undefined);
});

for (const [width, uncertain] of [
  [1363, false],
  [820, false],
  [360, true],
]) {
  test("Revisão, prévia e confirmação isolada " + width, async (t) => {
    const video = width === 1363 && !!process.env.OP_VIDEO;
    const p = await scene(t, width, "&enabled=1" + (uncertain ? "&uncertain=1" : ""), video);
    const tick = async () => {
      if (video) await p.waitForTimeout(900);
    };
    const action = (locator) => act(p, locator);
    const capture = async (phase) => {
      await fits(p);
      await p.screenshot({ path: output + "/anuncio-" + width + "-" + phase + ".png" });
      await tick();
    };
    await launch(p);
    await p.getByText("Disponíveis", { exact: true }).waitFor();
    await field(p, "name").fill(name);
    await tick();
    await next(p, /Público/);
    await field(p, "websiteUrl").fill("https://imoveis.example/varandas");
    await action(btn(dialog(p), "Stories do Facebook"));
    await field(p, "housingConfirmed").check();
    await tick();
    await next(p, /Orçamento/);
    await field(p, "budget.amountMinor").fill("39,90");
    await field(p, "budget.startTime").fill("2026-12-14T09:00");
    await field(p, "budget.endTime").fill("2026-12-21T00:00");
    if (width < 960) await action(btn(dialog(p), "Ver prévia"));
    const estimate = await text(p.locator(".studio-estimate"));
    assert.match(estimate, /279,30/);
    assert.match(estimate, /39,90 × 7 dias/);
    await capture("valor");
    await next(p, /Criativo/);
    const picker = field(p, "creative.imageHash");
    if (!video) {
      const file = dialog(p).locator("input[type=file]");
      await file.setInputFiles({
        name: "teste.png",
        mimeType: "image/png",
        buffer: Buffer.from("Arquivo inválido"),
      });
      await p.getByText(/Envio não confirmado. Confira a biblioteca/).waitFor();
      assert.equal(await count(p, "uploads"), 0);
      await file.setInputFiles("src/assets/properties/cobertura-itaim.jpg");
      await p.locator(".studio-assets [aria-pressed=true]").waitFor();
      assert.equal(await count(p, "uploads"), 1);
    }
    await picker.fill("jardins");
    assert.equal(await p.locator(".studio-assets li").count(), 1);
    await action(btn(dialog(p), /Jardins/));
    await picker.fill("");
    await field(p, "creative.message").fill(
      "Conheça as plantas e encontre o espaço ideal para receber amigos.",
    );
    await tick();
    await next(p, /Revisão/);
    const issue = btn(dialog(p), /Escreva o título/);
    await issue.press("Enter");
    await field(p, "creative.title").waitFor();
    await p.waitForFunction(() => document.activeElement?.name === "creative.title");
    await field(p, "creative.title").fill("Sua varanda no Centro");
    if (width < 960) await action(btn(dialog(p), "Ver prévia"));
    await p.locator(".studio-post-image img[data-state=ready]").waitFor();
    await capture("criativo");
    await p.getByLabel("Enquadramento").selectOption("Stories");
    await tick();
    await next(p, /Revisão/);
    const confirm = dialog(p).getByRole("checkbox");
    const send = btn(dialog(p), /Criar pausado na Meta/);
    assert.ok(await send.isDisabled());
    await confirm.check();
    assert.ok(await send.isEnabled());
    await action(btn(dialog(p), /Editar conta e identidade/));
    await field(p, "name").fill(name + " · teste");
    assert.equal(await field(p, "name").inputValue(), name + " · teste");
    await action(step(p, 4));
    assert.ok(await send.isDisabled());
    assert.ok(!(await confirm.isChecked()));
    await action(btn(dialog(p), "Salvar rascunho"));
    await status(p)
      .getByText(/Salvo no servidor/)
      .waitFor();
    await tick();
    await capture("revisao");
    await close(p);
    await tick();
    await action(btn(p, new RegExp(name)));
    await confirm.waitFor();
    await tick();
    if (video) {
      const recording = p.video();
      await p.context().close();
      await recording.saveAs(output + "/videos/rascunho.webm");
      await recording.delete();
      return;
    }
    await confirm.check();
    await send.dblclick();
    await status(p)
      .getByText(uncertain ? /Salvo no servidor/ : /Criado pausado/)
      .waitFor();
    if (uncertain)
      await dialog(p)
        .getByText(/Envio sem confirmação/)
        .waitFor();
    assert.equal(await count(p, "submits"), 1);
    assert.equal(await send.count(), 0);
  });
}

const googlePage = "marketing?area=campaigns&agency=cordial&platform=google&competence=2026-12";
test("Google desconectado salva o rascunho", async (t) => {
  const p = await scene(t, 390, "&offline=1", false, googlePage);
  await launch(p);
  await dialog(p)
    .getByText(/Conexão indisponível. Você pode salvar/)
    .waitFor();
  await field(p, "name").fill(name);
  await act(p, btn(dialog(p), "Salvar rascunho"));
  await status(p)
    .getByText(/Rascunho salvo/)
    .waitFor();
  await act(p, step(p, 4));
  assert.ok(await btn(p, /Validar no Google/).isDisabled());
  assert.ok(await btn(p, /Criar pausada/).isDisabled());
  await close(p);
  await p.reload();
  await act(p, btn(p, new RegExp(name)));
  await field(p, "dailyBudget").waitFor();
  assert.equal(await count(p, "googleSaves"), 1);
});
for (const width of [1363, 360]) {
  test("Google pesquisa com confirmação e revisão " + width, async (t) => {
    const p = await scene(t, width, width === 360 ? "&uncertain=1" : "", false, googlePage);
    await launch(p);
    await close(p);
    assert.equal(await count(p, "googleSaves"), 0);
    await launch(p);
    await field(p, "name").fill(name);
    await next(p, /Público/);
    await next(p, /Orçamento/);
    await field(p, "dailyBudget").fill("24,90");
    await field(p, "maxCpc").fill("0,90");
    await field(p, "startDate").fill("2026-12-14");
    await field(p, "endDate").fill("2026-12-21");
    await next(p, /Grupos/);
    await field(p, "groups.0.name").fill("Pesquisa Centro");
    await field(p, "groups.0.keyword").fill("apartamentos no centro");
    await field(p, "groups.0.0.finalUrl").fill("https://imoveis.example/centro");
    for (const [i, value] of [
      "Varanda no Centro",
      "Conheça nossos imóveis",
      "Agende sua visita",
    ].entries())
      await dialog(p)
        .getByLabel(new RegExp("^Título " + (i + 1)))
        .fill(value);
    for (const [i, value] of [
      "Visite um apartamento decorado.",
      "Confira horários disponíveis.",
    ].entries())
      await dialog(p)
        .getByLabel(new RegExp("^Descrição " + (i + 1)))
        .fill(value);
    if (width < 960) await act(p, btn(dialog(p), "Ver prévia"));
    await fits(p);
    assert.match(await text(p.locator(".studio-estimate")), /199,20/);
    assert.match(await text(p.locator(".studio-google-preview")), /Varanda no Centro/);
    await p.screenshot({ path: output + "/pesquisa-" + width + ".png" });
    await next(p, /Revisão/);
    await btn(dialog(p), /Confirme a declaração/).press("Enter");
    await p.waitForFunction(() => document.activeElement?.name === "noEUPoliticalAdvertising");
    await field(p, "noEUPoliticalAdvertising").check();
    await act(p, btn(dialog(p), /Validar no Google/));
    await dialog(p)
      .getByText(/Validação aceita/)
      .waitFor();
    await dialog(p).getByRole("checkbox").last().check();
    await btn(dialog(p), /Criar pausada/).dblclick();
    if (width === 360)
      await dialog(p)
        .getByText(/Envio sem confirmação/)
        .waitFor();
    else await btn(dialog(p), /Abrir campanha/).waitFor();
    assert.equal(await count(p, "googleSubmits"), 1);
    assert.equal(await btn(dialog(p), /Criar pausada/).count(), 0);
    if (width === 1363) {
      await btn(dialog(p), /Abrir campanha/).click();
      await p.getByLabel("Detalhes da campanha Google").waitFor();
    }
  });
}
test("Google display com biblioteca de imagens", async (t) => {
  const p = await scene(t, 1363, "", false, googlePage);
  await launch(p);
  await btn(dialog(p), /Display responsivo/).click();
  await step(p, 3).click();
  await p
    .locator("[aria-label='Imagem horizontal']")
    .getByRole("button", { name: "Biblioteca Google" })
    .click();
  await btn(dialog(p), /Fachada horizontal/).click();
  await p.locator(".studio-post-image img[data-state=ready]").waitFor();
  await fits(p);
});

for (const width of [1363, 360]) {
  test("Escolha de plataforma e foco ao voltar · " + width, async (t) => {
    const p = await scene(
      t,
      width,
      "",
      false,
      "marketing?agency=cordial&area=campaigns&competence=2026-12",
    );
    const trigger = btn(p, /^Criar campanha$/);
    for (const platform of ["Meta Ads", "Google Ads"]) {
      await act(p, trigger);
      const item = p.getByRole("menuitem", { name: platform, exact: true });
      if (width === 1363) await item.press("Enter");
      else await item.tap();
      await dialog(p).waitFor();
      assert.match(await text(dialog(p)), platform === "Meta Ads" ? /Meta/ : /Google/);
      await close(p);
      await p.waitForFunction(() => document.activeElement?.closest(".mkt-create"));
    }
    assert.equal(await count(p, "saves"), 0);
  });
}
