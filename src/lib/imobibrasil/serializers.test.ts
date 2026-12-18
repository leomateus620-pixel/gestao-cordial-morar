import test from "node:test";
import assert from "node:assert/strict";

import {
  areaToString,
  boolToImageSimNao,
  boolToSimNao,
  buildExternalReference,
  hashPayload,
  moneyToString,
  normalizeExibirEnderecoSite,
  normalizeLabel,
  sanitizeRichText,
  sanitizedLength,
  serializeProperty,
  toFinalidade,
  type LocalPropertyForSync,
  type ResolvedProviderCodes,
} from "./serializers.ts";

const base: LocalPropertyForSync = {
  id: "1f9d2c34-5678-4abc-9def-0123456789ab",
  operacao: "venda",
  tipo: "Casa",
};

test("área decimal vira string com vírgula", () => {
  assert.equal(areaToString(140.8), "140,80");
  assert.equal(areaToString(200), "200");
  assert.equal(areaToString(0), undefined);
  assert.equal(areaToString(null), undefined);
});

test("dinheiro em reais inteiros e Consulte nunca vira zero", () => {
  assert.equal(moneyToString(450000), "450000");
  assert.equal(moneyToString(0), undefined);
  assert.equal(moneyToString(null), undefined);
  const payload = serializeProperty({ ...base, valor: 450000, valor_modo: "consulte" }, {}, { mode: "insert" });
  assert.equal(payload["valorImovel"], undefined);
});

test("booleanos usam sim/nao no JSON e sim/nao na imagem", () => {
  assert.equal(boolToSimNao(true), "sim");
  assert.equal(boolToSimNao(false), "nao");
  assert.equal(boolToSimNao(null), undefined);
  assert.equal(boolToImageSimNao(true), "sim");
  assert.equal(boolToImageSimNao(false), "nao");
});

test("exibirEnderecoSite oculta a rua por padrão", () => {
  assert.equal(normalizeExibirEnderecoSite("personalizado"), "personalizado");
  assert.equal(normalizeExibirEnderecoSite("Sim"), "sim");
  assert.equal(normalizeExibirEnderecoSite(""), "nao");
  assert.equal(normalizeExibirEnderecoSite(null), "nao");
  assert.equal(normalizeExibirEnderecoSite("Completo"), "nao");
});

test("payload público esconde rua e não envia mapa", () => {
  const payload = serializeProperty(
    { ...base, logradouro: "Rua X", numero: "185", mapa: "-27.87,-54.48" },
    {},
    { mode: "update" },
  );
  assert.equal(payload["exibirEnderecoSite"], "nao");
  assert.equal(payload["mapa"], undefined);
  assert.equal(payload["exibirEnderecoSitePersonalizado"], undefined);
  const visivel = serializeProperty({ ...base, exibir_endereco_site: "sim" }, {}, { mode: "update" });
  assert.equal(visivel["exibirEnderecoSite"], "sim");
});

test("finalidade deriva de operacao quando ausente", () => {
  assert.equal(toFinalidade({ ...base, operacao: "aluguel" }), "locacao");
  assert.equal(toFinalidade({ ...base, finalidade: "temporada" }), "temporada");
  assert.equal(toFinalidade(base), "venda");
});

test("campos vazios são omitidos em vez de virar null", () => {
  const payload = serializeProperty({ ...base, bairro: "  ", cidade: null } as LocalPropertyForSync, {}, {
    mode: "insert",
  });
  assert.equal("bairro" in payload, false);
  assert.equal("codigoCidade" in payload, false);
  assert.equal("dormitorios" in payload, false);
});

test("descricaoTipoImovel só existe na criação", () => {
  const codes: ResolvedProviderCodes = { descricaoTipoImovel: "Casa", codigoTipoImovel: "12" };
  const insert = serializeProperty(base, codes, { mode: "insert" });
  const update = serializeProperty(base, codes, { mode: "update" });
  assert.equal(insert["descricaoTipoImovel"], "Casa");
  assert.equal("descricaoTipoImovel" in update, false);
  assert.equal(update["codigoTipoImovel"], "12");
});

test("tipoareaConstruida preserva o a minúsculo e só viaja com a área", () => {
  const withArea = serializeProperty({ ...base, area_construida: 98.5 }, { tipoAreaConstruida: "3" }, {
    mode: "insert",
  });
  assert.equal(withArea["areaConstruida"], "98,50");
  assert.equal(withArea["tipoareaConstruida"], "3");
  const withoutArea = serializeProperty(base, { tipoAreaConstruida: "3" }, { mode: "insert" });
  assert.equal("tipoareaConstruida" in withoutArea, false);
});

test("referência externa é estável a partir do UUID", () => {
  const first = buildExternalReference(base.id);
  const second = buildExternalReference(base.id);
  assert.equal(first, second);
  assert.equal(first, "GC-1F9D2C345678");
  const payload = serializeProperty(base, {}, { mode: "insert" });
  assert.equal(payload["referencia"], first);
});

test("códigos de catálogo nunca são inventados", () => {
  const payload = serializeProperty({ ...base, cidade: "Passo Fundo" } as LocalPropertyForSync, {}, {
    mode: "insert",
  });
  assert.equal("codigoCidade" in payload, false);
  assert.equal("codigoTipoImovel" in payload, false);
});

test("mapeamentos de Cordial e Morar produzem códigos distintos", () => {
  const cordial = serializeProperty(base, { codigoTipoImovel: "7", codigoCidade: "101" }, { mode: "update" });
  const morar = serializeProperty(base, { codigoTipoImovel: "23", codigoCidade: "884" }, { mode: "update" });
  assert.equal(cordial["codigoTipoImovel"], "7");
  assert.equal(morar["codigoTipoImovel"], "23");
  assert.notEqual(cordial["codigoCidade"], morar["codigoCidade"]);
  assert.notEqual(hashPayload(cordial), hashPayload(morar));
});

test("hash é determinístico e ignora ordem das chaves", () => {
  const a = serializeProperty({ ...base, bairro: "Centro", valor: 100 }, {}, { mode: "insert" });
  const b = serializeProperty({ ...base, valor: 100, bairro: "Centro" }, {}, { mode: "insert" });
  assert.equal(hashPayload(a), hashPayload(b));
  const c = serializeProperty({ ...base, bairro: "Boqueirão", valor: 100 }, {}, { mode: "insert" });
  assert.notEqual(hashPayload(a), hashPayload(c));
});

test("empreendimento só aparece quando habilitado", () => {
  const off = serializeProperty({ ...base, nome_empreendimento: "Residencial X" }, {}, { mode: "insert" });
  assert.equal("nomeEmpreendimento" in off, false);
  const on = serializeProperty(
    { ...base, tratar_empreendimento: true, nome_empreendimento: "Residencial X" },
    {},
    { mode: "insert" },
  );
  assert.equal(on["nomeEmpreendimento"], "Residencial X");
  assert.equal(on["tratarEmpreendimento"], "sim");
});

test("normalizeLabel remove acentos e pontuação", () => {
  assert.equal(normalizeLabel("Sala Comercial / Loja"), "sala comercial loja");
  assert.equal(normalizeLabel("Chácara"), "chacara");
});

test("sanitizeRichText preserva emojis como entidades, acentos e quebras", () => {
  const input = "✨ Casa à venda!\n🔹 01 quarto\n✔️ Localização — próximo a tudo";
  const out = sanitizeRichText(input) ?? "";
  assert.equal(
    out,
    "&#10024; Casa à venda!<br />&#128313; 01 quarto<br />&#10004;&#65039; Localização &#8212; próximo a tudo",
  );
  assert.equal(/[?]/.test(out), false);
  assert.equal(out.includes("- 01 quarto"), false);
});


test("sanitizeRichText devolve undefined para vazio", () => {
  assert.equal(sanitizeRichText("   "), undefined);
  assert.equal(sanitizeRichText(null), undefined);
});

test("campos internos não vão para os sites", () => {
  const payload = serializeProperty(
    {
      ...base,
      descricao_imovel: "Casa ótima",
      observacao_imovel: "Chave na imobiliária",
      outras_informacoes: "Proprietário só atende à tarde",
    } as LocalPropertyForSync,
    {} as ResolvedProviderCodes,
    { mode: "insert" },
  );
  const raw = JSON.stringify(payload);
  assert.equal(raw.includes("Chave na imobili"), false);
  assert.equal(raw.includes("s\u00f3 atende"), false);
});

test("descrição longa respeita 1500 bytes sem quebrar entidade nem <br />", () => {
  const long = ("✨ Casa ótima com pátio amplo e churrasqueira.\n".repeat(60)).trim();
  const payload = serializeProperty({ ...base, descricao_imovel: long } as LocalPropertyForSync, {}, {
    mode: "insert",
  });
  const out = String(payload["descricaoImovel"]);
  assert.ok(new TextEncoder().encode(out).length <= 1500, `bytes ${new TextEncoder().encode(out).length}`);
  assert.ok(out.includes("&#10024;"));
  assert.equal(/&#\d*$/.test(out), false);
  assert.equal(/<[^>]*$/.test(out), false);
  assert.ok(String(payload["pontosFortesImovel"] ?? "").length > 0);
});


test("descrição curta não é alterada", () => {
  const payload = serializeProperty({ ...base, descricao_imovel: "✨ Casa nova\nÓtima" } as LocalPropertyForSync, {}, {
    mode: "insert",
  });
  assert.equal(payload["descricaoImovel"], "&#10024; Casa nova<br />Ótima");
});

test("sanitizedLength conta o tamanho já serializado", () => {
  assert.equal(sanitizedLength("a\nb"), "a<br />b".length);
  assert.equal(sanitizedLength(""), 0);
});

test("overflow da descrição continua em pontosFortesImovel, sem duplicar", () => {
  const bloco = "🏡 Casa nova de esquina com ótimo acabamento e área gourmet completa.\n";
  const longa = bloco.repeat(30) + "Valor do imóvel: R$ 450.000\nAgende sua visita, disponibilidade atualizada.";
  const payload = serializeProperty(
    { ...base, descricao_imovel: longa, pontos_fortes: "Perto do centro" } as LocalPropertyForSync,
    {},
    { mode: "insert" },
  );
  const desc = String(payload["descricaoImovel"]);
  const pontos = String(payload["pontosFortesImovel"]);
  const bytes = (t: string) => new TextEncoder().encode(t).length;
  assert.ok(bytes(desc) <= 1500);
  assert.equal(desc.endsWith("..."), false);
  assert.equal(/&#\d*$/.test(desc), false);
  assert.equal(/<[^>]*$/.test(desc), false);
  assert.ok(pontos.includes("Perto do centro"));
  assert.ok(pontos.includes("disponibilidade atualizada"));
  // continuação exata: desc + overflow reconstitui o texto sanitizado completo
  const full = String(sanitizeRichText(longa));
  const rebuilt = (desc + "<br />" + pontos.split("<br /><br />Perto do centro")[0]).replace(/\s+/g, "");
  assert.equal(rebuilt, full.replace(/\s+/g, ""));

  assert.ok(desc.includes("&#127969;"));
});

test("campos internos nunca vazam para o payload", () => {
  const payload = serializeProperty(
    {
      ...base,
      descricao_imovel: "Casa",
      observacao_imovel: "SEGREDO INTERNO",
      outras_informacoes: "OUTRO SEGREDO",
    } as LocalPropertyForSync,
    {},
    { mode: "insert" },
  );
  const json = JSON.stringify(payload);
  assert.equal(json.includes("SEGREDO INTERNO"), false);
  assert.equal(json.includes("OUTRO SEGREDO"), false);
});

test("pontos fortes não vazam controle interno para o site", () => {
  const payload = serializeProperty(
    {
      ...base,
      pontos_fortes: "comissão de 6%\n falta averbar a garagem\n Ag: Felipe/Geandré\nAmplo quintal",
    } as LocalPropertyForSync,
    {},
    { mode: "insert" },
  );
  const pontos = String(payload["pontosFortesImovel"] ?? "");
  assert.ok(pontos.includes("Amplo quintal"));
  assert.equal(/comiss/i.test(pontos), false);
  assert.equal(/averbar/i.test(pontos), false);
  assert.equal(/Ag:/i.test(pontos), false);
});

test("pontos fortes totalmente internos não viajam (limpeza é explícita)", () => {
  const payload = serializeProperty(
    { ...base, pontos_fortes: "comissão de 6%\nAg: Felipe" } as LocalPropertyForSync,
    {},
    { mode: "insert" },
  );
  assert.equal(payload["pontosFortesImovel"], undefined);
});

test("sigla do corretor sem dois-pontos e recados sobre o proprietário são removidos", () => {
  const payload = serializeProperty(
    {
      ...base,
      pontos_fortes: [
        "Ag. Pablo Backes",
        "78.000,00 para o proprietário",
        "350.000 proprietária",
        "Verificar disponibilidade e valor com o proprietário",
        "Imóvel alugado, agendar com o proprietário as visitas.",
        "Proprietártio aceita carro",
        "proprietáira que 700.000 pra ela",
        "Amplo quintal com churrasqueira",
      ].join("\n"),
    } as LocalPropertyForSync,
    {},
    { mode: "insert" },
  );
  const pontos = String(payload["pontosFortesImovel"] ?? "");
  assert.ok(pontos.includes("Amplo quintal com churrasqueira"));
  assert.equal(/propriet/i.test(pontos), false);
  assert.equal(/Pablo/i.test(pontos), false);
  assert.equal(/78\.000/.test(pontos), false);
});

test("frases comerciais legítimas continuam publicadas", () => {
  const payload = serializeProperty(
    {
      ...base,
      pontos_fortes: [
        "Aceita financiamento bancário",
        "Agenda de visitas flexível",
        "Garagem para dois carros",
        "Área de lazer completa",
      ].join("\n"),
    } as LocalPropertyForSync,
    {},
    { mode: "insert" },
  );
  const pontos = String(payload["pontosFortesImovel"] ?? "");
  assert.ok(pontos.includes("Aceita financiamento bancário"));
  assert.ok(pontos.includes("Agenda de visitas flexível"));
  assert.ok(pontos.includes("Garagem para dois carros"));
  assert.ok(pontos.includes("Área de lazer completa"));
});

test("semi mobiliado nunca é enviado como mobiliado: sim", async () => {
  const { flagToSimNao } = await import("./serializers");
  assert.equal(flagToSimNao("semi"), "nao");
  assert.equal(flagToSimNao("true"), "sim");
  assert.equal(flagToSimNao("false"), "nao");
  assert.equal(flagToSimNao("talvez"), undefined);
  assert.equal(flagToSimNao(null), undefined);
});
