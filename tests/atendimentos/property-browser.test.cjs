const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require(process.env.CRM_PLAYWRIGHT_MODULE || "playwright");
const preview =
  process.env.CRM_PREVIEW_URL || "http://127.0.0.1:5181/tests/atendimentos/preview.html";
const main = (index) => "40000000-0000-4000-8000-00000000000" + index;

for (const width of [1366, 390]) {
  test("cadastro, troca rápida e reabertura · " + width, async () => {
    const browser = await chromium.launch({ channel: process.env.CRM_CHROME_CHANNEL });
    try {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      });
      page.setDefaultTimeout(9000);
      await page.goto(preview + "?count=1&initial=list&role=admin_owner");
      await page
        .getByRole("button", { name: /^novo( atendimento)?$/i })
        .filter({ visible: true })
        .first()
        .click();
      await page.getByLabel("Nome do contato").fill("Consulta de homologação");
      await page.getByPlaceholder("(55) 99999-9999").fill("55988888888");
      await page.getByRole("button", { name: "Lead da imobiliária", exact: true }).click();
      const pick = page.getByRole("combobox", { name: "Escolher imóvel principal" });
      const button = (name) => page.getByRole("button", { name, exact: true });
      const choose = async (id) => {
        await button("Trocar imóvel").click();
        await pick.selectOption(main(id));
      };
      await pick.selectOption(main(0));
      await choose(1);
      await button("Selecionar Casa Oliveira").waitFor();
      await page.waitForTimeout(760); // primeira consulta termina depois da segunda
      assert.equal(await button("Selecionar Casa Aurora").count(), 0);
      await choose(2);
      await page.getByText(/Nenhum imóvel semelhante|Nenhuma alternativa compatível/i).waitFor();
      await choose(3);
      await page.getByText("Falha ao buscar semelhantes.").waitFor();
      await choose(0);
      await button("Selecionar Casa Aurora").click();
      await button("Trocar imóvel").click();
      page.once("dialog", (dialog) => dialog.dismiss());
      await pick.selectOption(main(1));
      await button("Remover Casa Aurora").waitFor();
      assert.equal(
        await page.getByLabel("Nome do contato").inputValue(),
        "Consulta de homologação",
      );
      await button("Selecionar Casa Jardim").click();
      const section = page.getByRole("region", { name: "Imóveis do atendimento" });
      if (process.env.CRM_EVIDENCE_DIR)
        await section.screenshot({ path: process.env.CRM_EVIDENCE_DIR + "/crm-" + width + ".png" });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
      );
      await button("Salvar atendimento").click();
      await page
        .getByRole("button", { name: /(Ver|Abrir) atendimento de Consulta de homologação/i })
        .first()
        .click();
      const links = page.getByRole("region", { name: "Alternativas vinculadas" });
      await links.getByText("Casa Aurora", { exact: true }).waitFor();
      await links.getByText("Casa Jardim", { exact: true }).waitFor();
      await button("Editar atendimento").filter({ visible: true }).first().click();
      await button("Remover Casa Aurora").click();
      await button("Salvar alterações").click();
      if (!(await links.isVisible()))
        await page
          .getByRole("button", { name: /(Ver|Abrir) atendimento de Consulta de homologação/i })
          .first()
          .click();
      await links.getByText("Casa Jardim", { exact: true }).waitFor();
      await links.getByText("Casa Aurora", { exact: true }).waitFor({ state: "detached" });
    } finally {
      await browser.close();
    }
  });
}
