import assert from "node:assert/strict";
import { test } from "node:test";
import { byteLength, sanitizeRichText, serializeProperty } from "@/lib/imobibrasil/serializers";
import {
  AD_NOTICE,
  AD_VISIT,
  adBody,
  adChanges,
  adFactsInput,
  adModelFacts,
  adReviewFacts,
  adWarnings,
  brandsMentioned,
  canonicalAd,
  emptyAdExtras,
  fallbackOpening,
  isRemainingLine,
  publicAdFacts,
  validateAdOpening,
} from "./registration-ad";

const apartment = {
  operacao: "venda",
  tipo: "Apartamento",
  bairro: "Centro",
  cidade: "Santa Rosa",
  uf: "RS",
  dormitorios: 3,
  suites: 1,
  banheiros: 2,
  vagas: 1,
  areaPrincipal: 140,
  areaTipo: "Privativa",
  valor: 795000,
  valorModo: "fixo",
  aceitaFinanciamento: true,
} as const;

const opening = {
  headline: "Apartamento amplo no coração do Centro",
  paragraph:
    "Um apartamento pensado para o dia a dia da família, com 3 dormitórios e ambientes bem distribuídos.",
};
const blocks = (ad: string) => ad.split("\n\n");

test("gera o modelo oficial: blocos, emojis, ordem fixa e rodapé", () => {
  const facts = publicAdFacts(
    { ...apartment, salas: 1, areaConstruida: 160, mobiliado: true, permuta: true },
    {
      amenities: ["piscina", "churrasqueira", "elevador", "integrada", "lavanderia", "cozinha"],
      remaining: "forno elétrico\n- cortinas",
      impact: "",
    },
  );
  const ad = canonicalAd(adBody(facts, opening), facts);
  assert.deepEqual(blocks(ad), [
    "✨ Apartamento amplo no coração do Centro",
    opening.paragraph,
    "📍 Centro – Santa Rosa/RS",
    [
      "🏡 Características do imóvel:",
      "🔹 3 dormitórios",
      "🔹 1 suíte",
      "🔹 2 banheiros",
      "🔹 Sala de estar e jantar integradas",
      "🔹 Cozinha planejada",
      "🔹 Churrasqueira",
      "🔹 Lavanderia",
      "🔹 1 vaga de garagem",
      "🔹 Área privativa: 140 m²",
      "🔹 Área construída: 160 m²",
    ].join("\n"),
    [
      "✨ Diferenciais:",
      "✔️ Mobiliado",
      "✔️ Piscina",
      "✔️ Elevador",
      "✔️ Financiável",
      "✔️ Aceita permuta",
    ].join("\n"),
    ["🛋️ Permanecem no imóvel:", "* Forno elétrico", "* Cortinas"].join("\n"),
    AD_VISIT,
    `💰 R$\u00a0795.000,00`,
    AD_NOTICE,
  ]);
  assert.match(AD_VISIT, /^📲 Entre em contato com a nossa equipe e agende sua visita\.$/);
  assert.match(AD_NOTICE, /^⚠️ As informações, características, valores e disponibilidade/);
});

test("pontos fortes: maiúscula, sem repetição e permanência no bloco próprio", () => {
  const facts = publicAdFacts(
    {
      operacao: "venda",
      tipo: "Casa",
      bairro: "Bairro Cruzeiro - Loteamento Parque das Nações",
      cidade: "Santa Rosa",
      uf: "RS",
      dormitorios: 2,
      banheiros: 1,
      vagas: 1,
      salas: 1,
      areaTerreno: 140,
      areaConstruida: 70,
      valor: 250000,
      pontosFortes:
        "ficam os móveis\nmurada e cercada\nportão eletrônico\nMurada e cercada.\nfica próximo ao centro\nChurrasqueira",
    },
    { amenities: ["integrada", "churrasqueira", "portao"], remaining: "", impact: "" },
  );
  const ad = canonicalAd(adBody(facts), facts);
  assert.doesNotMatch(ad, /bairro Bairro|características cadastradas|Conheça este imóvel e confira/i);
  assert.match(ad, /📍 Bairro Cruzeiro - Loteamento Parque das Nações – Santa Rosa\/RS/);
  assert.match(
    ad,
    /🏡 Características do imóvel:\n🔹 2 dormitórios\n🔹 1 banheiro\n🔹 Sala de estar e jantar integradas\n🔹 Churrasqueira\n🔹 1 vaga de garagem\n🔹 Área construída: 70 m²\n🔹 Área do terreno: 140 m²\n\n/,
  );
  assert.match(
    ad,
    /✨ Diferenciais:\n✔️ Portão eletrônico\n✔️ Murada e cercada\n✔️ Fica próximo ao centro\n\n🛋️ Permanecem no imóvel:\n\* Móveis\n\n📲/,
  );
  assert.equal(isRemainingLine("permanece o ar-condicionado"), true);
  assert.equal(isRemainingLine("Móveis planejados ficam no imóvel"), true);
  assert.equal(isRemainingLine("fica a 5 minutos do centro"), false);
});

test("mobília em três estados e blocos vazios omitidos", () => {
  const base = { operacao: "venda", tipo: "Terreno", bairro: "Centro", cidade: "Santa Rosa", valor: 90000 } as const;
  const none = publicAdFacts({ ...base, mobiliado: false }, emptyAdExtras);
  const semi = publicAdFacts({ ...base, mobiliado: "semi" }, emptyAdExtras);
  const full = publicAdFacts({ ...base, mobiliado: true }, emptyAdExtras);
  const empty = adBody(none);
  assert.doesNotMatch(empty, /Diferenciais|Permanecem|Características|obiliado/);
  assert.match(empty, /^✨ .+\n\n.+\n\n📍 Centro – Santa Rosa$/);
  assert.match(adBody(semi), /✨ Diferenciais:\n✔️ Semi mobiliado$/);
  assert.match(adBody(full), /✨ Diferenciais:\n✔️ Mobiliado$/);
  // Anúncios já revisados (sem "semi") mantêm a mesma impressão digital.
  assert.equal(JSON.stringify(adReviewFacts(none, base, [])).includes("semi"), false);
  assert.deepEqual(adChanges(adReviewFacts(none, base, []), adReviewFacts(semi, base, [])), [
    "Comodidades e diferenciais",
  ]);
});

test("rodapé não duplica convite, valor ou aviso já escritos", () => {
  const facts = publicAdFacts(apartment, emptyAdExtras);
  const generated = canonicalAd(adBody(facts, opening), facts);
  assert.equal(canonicalAd(generated, facts), generated);
  const manual =
    "✨ Texto próprio\n\n📲 Entre em contato com a equipe da Morar Imóveis e agende sua visita.\n\n💰 R$ 795.000,00\n\n⚠️ Valores sujeitos a alteração sem aviso prévio.";
  assert.equal(canonicalAd(manual, facts), manual);
  const legacy =
    "Casa à venda\n\nAgende uma visita com a nossa equipe.\n\nR$ 795.000,00\n\nInformações, valores e disponibilidade podem mudar. Confirme os dados e a disponibilidade com a imobiliária.";
  assert.equal(canonicalAd(legacy, facts), legacy);
  const partial = canonicalAd("Só o texto\n\nValor sob consulta", facts);
  assert.equal(partial, `Só o texto\n\nValor sob consulta\n\n${AD_VISIT}\n\n${AD_NOTICE}`);
  assert.equal(canonicalAd("  ", facts), "");
  assert.deepEqual(brandsMentioned("Casa pronta para morar, cordial e acolhedora"), []);
  assert.deepEqual(brandsMentioned("Fale com a Morar Imóveis"), ["morar"]);
});

test("a consulta omite valor armazenado e locação mantém a área útil e a periodicidade", () => {
  const input = {
    ...apartment,
    operacao: "aluguel",
    areaTipo: "Útil",
    mobiliado: false,
    suites: null,
  } as const;
  const exact = publicAdFacts({ ...input, valor: 2300 }, emptyAdExtras);
  assert.match(canonicalAd(adBody(exact), exact), /💰 R\$\s2\.300,00 \/ mês/);
  const facts = publicAdFacts({ ...input, valorModo: "consulte" }, emptyAdExtras);
  const ad = canonicalAd(adBody(facts), facts);
  assert.match(ad, /Área útil: 140 m²/);
  assert.match(ad, /💰 Valor sob consulta/);
  assert.doesNotMatch(ad, /privativa|Financiável|Mobiliado|R\$|suíte|Permanecem/);
});

test("texto alternativo sem IA: usa a sugestão, só dados cadastrados e varia entre imóveis", () => {
  const plain = publicAdFacts(apartment, emptyAdExtras);
  const alt = fallbackOpening(plain);
  assert.ok(alt.headline.length >= 8 && alt.paragraph.length >= 40);
  assert.doesNotMatch(
    `${alt.headline} ${alt.paragraph}`,
    /características cadastradas|Conheça o imóvel|bairro Bairro|R\$|agend/i,
  );
  assert.match(alt.paragraph, /3 dormitórios, 1 suíte, 2 banheiros e 1 vaga de garagem/);
  assert.deepEqual(fallbackOpening(plain), alt);
  const suggested = publicAdFacts(apartment, {
    ...emptyAdExtras,
    impact: "vista livre para a praça",
  });
  assert.equal(fallbackOpening(suggested).headline, "Vista livre para a praça");
  const headlines = new Set(
    ["Centro", "Bairro Cruzeiro", "Vila Sulina", "Glória", "Planalto", "Auxiliadora"].map(
      (bairro) =>
        fallbackOpening(publicAdFacts({ ...apartment, bairro }, emptyAdExtras)).headline.replace(
          bairro,
          "",
        ),
    ),
  );
  assert.ok(headlines.size > 1);
  const cruzeiro = fallbackOpening(
    publicAdFacts({ ...apartment, bairro: "Bairro Cruzeiro" }, emptyAdExtras),
  );
  assert.doesNotMatch(`${cruzeiro.headline} ${cruzeiro.paragraph}`, /bairro Bairro/i);
});

test("conferência da resposta da IA: sugestão, sem sugestão e dado não cadastrado", () => {
  const facts = publicAdFacts(
    { ...apartment, pontosFortes: "Sacada com vista para a praça" },
    { ...emptyAdExtras, amenities: ["piscina"], impact: "vista para a praça e sol da manhã" },
  );
  const withIdea = {
    headline: "✨ Vista para a praça e sol da manhã no Centro",
    paragraph:
      "Acordar com sol da manhã e vista para a praça é rotina neste apartamento de 3 dormitórios, com piscina no condomínio.",
  };
  assert.deepEqual(validateAdOpening(facts, withIdea), {
    headline: "Vista para a praça e sol da manhã no Centro",
    paragraph: withIdea.paragraph,
  });
  const noIdea = publicAdFacts(apartment, emptyAdExtras);
  assert.ok(validateAdOpening(noIdea, opening));
  const bad = (change: Partial<typeof opening>, f = noIdea) =>
    assert.equal(validateAdOpening(f, { ...opening, ...change }), null);
  bad({ paragraph: `${opening.paragraph} São 4 dormitórios no total.` });
  bad({ paragraph: `${opening.paragraph} Conta com duas suítes confortáveis.` });
  bad({ paragraph: `${opening.paragraph} Com 220 m² de área.` });
  bad({ paragraph: `${opening.paragraph} Tem piscina para o verão.` });
  bad({ paragraph: `${opening.paragraph} Por apenas R$ 700.000.` });
  bad({ paragraph: `${opening.paragraph} Fica na Rua Sete de Setembro.` });
  bad({ paragraph: `${opening.paragraph} Agende sua visita com a Cordial Imóveis.` });
  bad({ paragraph: "Conheça o imóvel. Entre as características cadastradas, confira 3 dormitórios." });
  bad({ headline: "x".repeat(121) });
  bad({ paragraph: "curto" });
  bad({ headline: "Linha" });
  assert.equal(validateAdOpening(noIdea, { opening: "direta", highlights: [] }), null);
  // Área cadastrada pode ser citada.
  assert.ok(validateAdOpening(noIdea, { ...opening, paragraph: `${opening.paragraph} São 140 m² privativos.` }));
});

test("campos ausentes têm atalho interno e alterações relevantes invalidam a revisão", () => {
  const missing = publicAdFacts({ ...apartment, dormitorios: null, suites: null }, emptyAdExtras);
  const filled = publicAdFacts(apartment, emptyAdExtras);
  assert.ok(adWarnings(missing).some((w) => w.message.startsWith("Dormitórios") && w.step === 2));
  assert.ok(!adWarnings(filled).some((w) => w.message.startsWith("Dormitórios")));
  const before = adReviewFacts(missing, apartment, ["cordial"]);
  const after = adReviewFacts(filled, apartment, ["morar", "cordial"]);
  assert.deepEqual(adChanges(before, after), [
    "Dormitórios, suítes, banheiros, vagas e salas",
    "Destinos",
  ]);
  assert.deepEqual(adChanges(after, adReviewFacts(filled, apartment, ["cordial", "morar"])), []);
});

test("a IA recebe sugestão e textos públicos, sem rua, valor, contato ou notas internas", () => {
  const values = {
    ...apartment,
    proprietarioNome: "Nome particular",
    proprietarioTelefone: "5511993332222",
    logradouro: "Rua Oculta",
    numero: "900",
    descricaoImovel: "Dado privado",
    observacaoImovel: "Agenciamento",
    pontosFortes:
      "Comissão do proprietário 20%\nÁrea de lazer\nPróximo à Rua das Flores, 120\nLigue 55 99999-1234\nAbaixo de R$ 800 mil",
  };
  const subset = adFactsInput(values);
  const input = adModelFacts(
    publicAdFacts(subset, {
      ...emptyAdExtras,
      impact: "pronto para morar",
      remaining: "Cortinas\nMóveis da Avenida Brasil 45",
    }),
  );
  assert.deepEqual(input.permanecemNoImovel, ["Cortinas"]);
  assert.equal(
    adModelFacts(publicAdFacts(subset, { ...emptyAdExtras, impact: "na Rua Oculta, 900" }))
      .sugestaoDoCorretor,
    "",
  );
  // No anúncio, o que o corretor digitou continua completo.
  assert.match(adBody(publicAdFacts(subset, emptyAdExtras)), /Próximo à Rua das Flores, 120/);
  assert.equal(input.sugestaoDoCorretor, "pronto para morar");
  assert.equal(input.bairro, "Centro");
  assert.deepEqual(input.diferenciais, ["Financiável", "Área de lazer"]);
  assert.ok(input.caracteristicas.includes("3 dormitórios"));
  assert.doesNotMatch(
    JSON.stringify(input),
    /Rua|Avenida|900|120|99999|R\$|privado|551199|particular|Comissão|795|Agenciamento/i,
  );
  assert.ok(!("proprietarioNome" in subset) && !("logradouro" in subset));
});

test("Imobi preserva os dois campos aprovados e recusa excesso de bytes sem truncar", () => {
  const description = sanitizeRichText("Área útil 🛋️\nR$ 230,00\nConfirme a disponibilidade.")!;
  const highlights = sanitizeRichText("Piscina\nLavanderia")!;
  assert.ok(byteLength(description) > description.length);
  const { descricaoImovel, pontosFortesImovel } = serializeProperty(
    {
      id: "5f130769-6406-451b-bbf1-18d59390f663",
      descricao_imovel: "Outro texto",
      pontos_fortes: "Outros pontos",
    },
    {},
    { mode: "insert", reviewedProse: { description, highlights } },
  );
  assert.equal(descricaoImovel, description);
  assert.equal(pontosFortesImovel, highlights);
  const max = { description: "é".repeat(750), highlights };
  assert.doesNotThrow(() =>
    serializeProperty({ id: "p" }, {}, { mode: "update", reviewedProse: max }),
  );
  assert.throws(
    () =>
      serializeProperty(
        { id: "p" },
        {},
        {
          mode: "update",
          reviewedProse: { ...max, description: max.description + "." },
        },
      ),
    /limite/,
  );
});

test("a integração pede a abertura com saída estruturada e confere a resposta", async (t) => {
  const { requestSolSuggestion, DEFAULT_AD_MODEL } = await import("./registration-ad.server");
  const facts = publicAdFacts(
    { ...apartment, pontosFortes: "Sol da manhã" },
    { ...emptyAdExtras, impact: "luz natural o dia todo" },
  );
  let reply = { model: "gpt-6.2-sol", status: "completed", ...opening };
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url, "https://ai.gateway.lovable.dev/v1/responses");
    assert.ok(options.signal);
    const request = JSON.parse(options.body as string);
    assert.equal(request.model, DEFAULT_AD_MODEL);
    assert.equal(request.store, false);
    assert.equal(request.text.format.type, "json_schema");
    assert.equal(request.text.format.strict, true);
    assert.deepEqual(request.text.format.schema.required, ["headline", "paragraph"]);
    assert.equal(request.tools, undefined);
    assert.match(JSON.stringify(request.input), /luz natural o dia todo[^]*Sol da manhã/);
    assert.doesNotMatch(JSON.stringify(request.input), /795/);
    const { model, status, headline, paragraph } = reply;
    return Response.json({
      model,
      status,
      output: [{ content: [{ type: "output_text", text: JSON.stringify({ headline, paragraph }) }] }],
    });
  });
  assert.deepEqual(await requestSolSuggestion(facts, "chave-fictícia-qa"), {
    status: "sol",
    suggestion: opening,
  });
  reply = { ...reply, paragraph: `${opening.paragraph} Tem 5 suítes e piscina aquecida.` };
  assert.deepEqual(await requestSolSuggestion(facts, "chave-fictícia-qa"), {
    status: "unavailable",
  });
  reply = { ...reply, ...opening, model: "gpt-6.2-astra" };
  assert.deepEqual(await requestSolSuggestion(facts, "chave-fictícia-qa"), {
    status: "unavailable",
  });
});

test("falha do gateway conserva a geração local no modelo oficial", async (t) => {
  const { requestSolSuggestion } = await import("./registration-ad.server");
  t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Gateway indisponível");
  });
  const facts = publicAdFacts(apartment, emptyAdExtras);
  assert.deepEqual(await requestSolSuggestion(facts, "chave-fictícia-qa"), {
    status: "unavailable",
  });
  assert.match(
    canonicalAd(adBody(facts), facts),
    /^✨ [^]*📍 Centro[^]*🔹 3 dormitórios[^]*📲 Entre em contato[^]*💰[^]*⚠️/,
  );
});

test("descrição editada à mão só é trocada com confirmação", async () => {
  const { needsReplaceConfirmation } = await import("./registration-ad.server");
  assert.equal(needsReplaceConfirmation(null, null, "novo"), false);
  assert.equal(needsReplaceConfirmation("aprovado\r\n", "aprovado", "novo"), false);
  assert.equal(needsReplaceConfirmation("manual", "aprovado", "manual"), false);
  assert.equal(needsReplaceConfirmation("manual", "aprovado", "novo"), true);
  assert.equal(needsReplaceConfirmation("manual", null, "novo"), true);
});
