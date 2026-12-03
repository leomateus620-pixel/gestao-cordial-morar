const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require(process.env.CRM_PLAYWRIGHT_MODULE || "playwright");
const preview =
  process.env.CRM_PREVIEW_URL || "http://127.0.0.1:5181/tests/atendimentos/preview.html";

for (const width of [1366, 390]) {
  test("busca, cadastro e edição de imóveis vinculados · " + width, async () => {
    const browser = await chromium.launch({ channel: process.env.CRM_CHROME_CHANNEL });
    try {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      });
      page.setDefaultTimeout(9000);
      await page.goto(preview + "?count=1&initial=list&role=admin_owner&scenario=imoveis", {
        waitUntil: "domcontentloaded",
        timeout: 30000,
      });
      const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
      const form = () => page.getByRole("region", { name: "Imóveis vinculados" }).filter({ visible: true }).last();
      const contact = page.getByLabel("Nome do contato");
      const search = page.getByRole("textbox", { name: "Buscar imóvel no catálogo" });
      const select = (label) =>
        page.locator("form label").filter({ has: page.getByText(label, { exact: true }) }).locator("select");
      const add = async (term, title) => {
        if (!(await search.isVisible())) await form().getByRole("button", { name: "Adicionar imóvel", exact: true }).first().click();
        await search.fill(term);
        await page.getByRole("list", { name: "Resultados da busca" })
          .getByRole("button", { name: new RegExp("^Adicionar " + title) }).click();
      };
      const openRecord = () =>
        button(/(Ver|Abrir) atendimento de Consulta de homologação/i).first().click();
      const count = (n) => form().getByText(n + "/5", { exact: true }).waitFor();

      await button(/^novo( atendimento)?$/i).filter({ visible: true }).first().click();
      await contact.fill("Consulta de homologação");
      await page.getByPlaceholder("(55) 99999-9999").fill("55988888888");
      await button("Lead da imobiliária").click();
      await select("Tipo de imóvel").selectOption("apartamento");

      await count(0);
      await form().getByRole("button", { name: "Adicionar imóvel", exact: true }).click();
      await search.fill("3458");
      await page.getByText("Encontrado pelo código 3458 da Morar", { exact: true }).waitFor();
      await add("3458", "Casa Horizonte");
      await add("QA-2", "Casa Aurora");
      await count(2);
      assert.equal(await contact.inputValue(), "Consulta de homologação");
      await button("Salvar atendimento").click();
      await openRecord();
      const detail = page.getByRole("region", { name: "Imóveis vinculados" }).filter({ visible: true });
      await detail.getByText("Casa Horizonte", { exact: true }).waitFor();
      const links = detail.getByRole("link", { name: "Abrir imóvel em nova aba" });
      assert.equal(await links.count(), 2);
      assert.equal(await links.first().getAttribute("target"), "_blank");
      assert.equal(await links.first().getAttribute("rel"), "noopener noreferrer");

      await button("Editar atendimento").filter({ visible: true }).first().click();
      await count(2);
      await button(/^Ver semelhantes a Casa Aurora/).click();
      await button(/Semelhantes a .* Casa Aurora/).waitFor();
      await button(/^Adicionar semelhante Casa Jardim/).click();
      await count(3);
      await add("QA-4", "Casa Oliveira");
      await add("QA-5", "Casa Primavera");
      await count(5);
      await form().getByText("Limite de cinco imóveis. Remova um vínculo para liberar uma vaga.").waitFor();
      await search.fill("QA-6");
      const sixth = page.getByRole("list", { name: "Resultados da busca" })
        .getByRole("button", { name: /^Adicionar Casa Figueira/ });
      await sixth.waitFor();
      assert.equal(await sixth.isDisabled(), true);

      await button(/^Tornar principal Casa Jardim/).click();
      await form().getByRole("article").filter({ hasText: "Casa Jardim" })
        .getByText("Principal", { exact: true }).waitFor();
      await button(/^Remover Casa Jardim/).click();
      await form().getByRole("article").filter({ hasText: "Casa Horizonte" })
        .getByText("Principal", { exact: true }).waitFor();
      await count(4);
      await add("QA-6", "Casa Figueira");
      await count(5);
      if (process.env.CRM_EVIDENCE_DIR)
        await form().screenshot({ path: process.env.CRM_EVIDENCE_DIR + "/crm-" + width + ".png" });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
      );

      await button("Salvar alterações").click();
      await contact.waitFor({ state: "hidden" });
      await page.reload();
      await openRecord();
      await detail.getByText("Casa Figueira", { exact: true }).waitFor();
      assert.equal(await links.count(), 5);
      await detail.getByRole("article").filter({ hasText: "Casa Horizonte" })
        .getByText("Principal", { exact: true }).waitFor();
      assert.equal(await detail.getByText("Casa Jardim", { exact: true }).count(), 0);

      await button("Editar atendimento").filter({ visible: true }).first().click();
      await count(5);
      const agency = select("Imobiliária");
      const prompt = page.waitForEvent("dialog");
      const changedAgency = agency.selectOption("morar");
      const dialog = await prompt;
      assert.match(dialog.message(), /Casa Horizonte/);
      await dialog.dismiss();
      await changedAgency;
      await count(5);
      assert.equal(await agency.inputValue(), "cordial");
      assert.equal(await contact.inputValue(), "Consulta de homologação");
    } finally {
      await browser.close();
    }
  });
}
