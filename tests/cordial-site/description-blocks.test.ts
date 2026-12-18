import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { descriptionBlocks } from "../../src/lib/cordial-site/description-blocks";

const render = (text: string) =>
  renderToStaticMarkup(
    createElement(
      "div",
      { className: "cs-prose" },
      descriptionBlocks(text).map((block, i) => createElement("p", { key: i }, block)),
    ),
  );

test("descrição no modelo oficial: um parágrafo por bloco, linhas do bloco juntas", () => {
  const ad = [
    "✨ Frase de impacto",
    "Parágrafo introdutório.",
    "📍 Centro – Santa Rosa/RS",
    "🏡 Características do imóvel:\n🔹 2 dormitórios\n🔹 1 banheiro",
    "🛋️ Permanecem no imóvel:\n* Móveis",
    "💰 R$ 250.000,00",
  ].join("\n\n");
  assert.deepEqual(descriptionBlocks(ad), ad.split("\n\n"));
  assert.equal(
    render(ad),
    '<div class="cs-prose"><p>✨ Frase de impacto</p><p>Parágrafo introdutório.</p><p>📍 Centro – Santa Rosa/RS</p>' +
      "<p>🏡 Características do imóvel:\n🔹 2 dormitórios\n🔹 1 banheiro</p><p>🛋️ Permanecem no imóvel:\n* Móveis</p><p>💰 R$ 250.000,00</p></div>",
  );
});

test("descrições antigas continuam completas e legíveis", () => {
  const lineByLine = "Casa com 3 dormitórios\nSala ampla\nGaragem coberta";
  assert.deepEqual(descriptionBlocks(lineByLine), [lineByLine]);
  assert.match(render(lineByLine), /Casa com 3 dormitórios\nSala ampla\nGaragem coberta/);
  const messy = "Primeiro bloco  \r\n \r\n\r\n\r\nSegundo bloco\r\nmesma seção\n\n";
  assert.deepEqual(descriptionBlocks(messy), ["Primeiro bloco", "Segundo bloco\nmesma seção"]);
  assert.deepEqual(descriptionBlocks("Texto de um parágrafo só."), ["Texto de um parágrafo só."]);
  assert.deepEqual(descriptionBlocks("  \n \n"), []);
});

test("o CSS dá espaço entre os blocos nas duas marcas e mantém as quebras de linha", async () => {
  const { readFile } = await import("node:fs/promises");
  const css = (name: string) =>
    readFile(new URL(`../../src/components/cordial-site/${name}`, import.meta.url), "utf8");
  const [site, morar] = await Promise.all([css("site.css"), css("morar.css")]);
  assert.match(site, /\.cs-prose \{[^}]*white-space: pre-line/);
  assert.match(site, /\.cordial-site:not\(\.morar-site\) \.cs-prose p \+ p \{\s*margin-top: 14px/);
  assert.match(morar, /\.morar-site \.cs-prose p \+ p \{\s*margin-top: 14px/);
});
