import assert from "node:assert/strict";
import { test } from "node:test";
import { leadSchema, searchParams, type PublicProperty } from "../../src/lib/cordial-site/contract";
import { districtIndex } from "../../src/lib/cordial-site/district-index";
import {
  propertyUrl,
  propertyWhatsapp,
  searchNavigationContext,
} from "../../src/lib/cordial-site/experience";
import { displayArea, priceLabel, propertyPath } from "../../src/lib/cordial-site/presentation";
import { requestedSiteSearch } from "../../src/lib/cordial-site/search-settings";
import { visitForQueue } from "../../src/lib/cordial-site/visit";
import { SITE_PUBLIC_HOSTS } from "../../src/lib/cordial-site/domains";

const id = "00000000-0000-4000-8000-000000000031";
const listing = {
  id,
  reference: "2001",
  operation: "aluguel",
  type: "Apartamento",
  city: "Santa Rosa",
  district: "Timbaúva",
} as PublicProperty;
const request = leadSchema.parse({
  kind: "interesse",
  requestId: "00000000-0000-4000-8000-000000000032",
  propertyId: id,
  operation: listing.operation,
  reference: listing.reference,
  name: "Teste local",
  phone: "5500000000000",
  message: "Gostaria de conhecer o imóvel.",
  consent: true,
  entryPath: "/origem-incorreta",
  visit: { day: "Segunda-feira", shift: "Manhã" },
});

test("a visita exige a publicação correspondente, preserva idempotência e informa preferência à triagem", () => {
  const resolved = visitForQueue(request, listing, "morar");
  assert.equal(resolved?.requestId, request.requestId);
  assert.equal(resolved?.kind, "interesse");
  assert.match(resolved!.message, /Pedido de visita · Morar · Ref. 2001 · aluguel/);
  assert.match(resolved!.message, /Segunda-feira[\s\S]*Manhã[\s\S]*Horário a combinar/);
  assert.match(
    resolved!.entryPath,
    /^\/imovel\/apartamento-para-alugar-timbauva-santa-rosa-ref-2001-/,
  );
  assert.equal(visitForQueue(request, undefined, "morar"), null);
  for (const patch of [
    { reference: "1001" },
    { id: request.requestId },
    { operation: "venda" as const },
  ])
    assert.equal(visitForQueue(request, { ...listing, ...patch }, "morar"), null);
  for (const patch of [
    { kind: "captacao" },
    { visit: { day: "amanhã" } },
    { visit: { confirmed: true } },
    { operation: undefined },
    { consent: false },
    { message: "x".repeat(2701) },
  ])
    assert.equal(leadSchema.safeParse({ ...request, ...patch }).success, false);
});

test("o GET inicial mantém bairro, valor, referência, modo de contagem e finalidade na URL", () => {
  assert.equal(requestedSiteSearch({ referencia: 1459 }).referencia, "1459");
  assert.equal(requestedSiteSearch({ referencia: "003455" }).referencia, "003455");
  assert.throws(() => requestedSiteSearch({ referencia: 1.3 }));
  assert.throws(() => requestedSiteSearch({ referencia: Number.MAX_SAFE_INTEGER + 1 }));
  for (const contagem of ["exata", "minima"]) {
    const parsed = requestedSiteSearch({
      regiao: "Santa Rosa|Timbaúva",
      precoMax: "1700",
      referencia: "2001",
      finalidade: "aluguel",
      dormitorios: "2",
      contagem,
    });
    const url = new URLSearchParams(searchParams({ ...parsed, ordem: "preco_asc" }));
    const result = requestedSiteSearch(Object.fromEntries(url));
    assert.equal(result.ordem, "preco_asc");
    assert.equal(result.cidade, "Santa Rosa");
    assert.equal(result.bairro, "Timbaúva");
    assert.equal(result.precoMax, 1700);
    assert.equal(result.finalidade, "aluguel");
    assert.equal(result.dormitorios, 2);
    assert.equal(result.referencia, "2001");
    assert.equal(result.exata, "sim");
    assert.equal(result.contagem, contagem);
  }
});

test("Centro e Central conservam nomes, cidade e estoque separados", () => {
  const entries = ["Centro", "Central", "Timbaúva", "Sem estoque"].map((value, i) => ({
    value,
    city: "Santa Rosa",
    count: 3 - i,
  }));
  const filter = districtIndex(entries, "nome");
  assert.deepEqual(filter("centro"), [entries[0]]);
  assert.deepEqual(filter("timbauva"), [entries[2]]);
  assert.deepEqual(filter(""), [entries[1], entries[0], entries[2]]);
  assert.deepEqual(districtIndex(entries, "quantidade")("santa rosa"), entries.slice(0, 3));
});

test("cada tipo de área mantém sua base e preço ausente é diferente de consulta", () => {
  const areas = { util: null, construida: null, terreno: null, total: 0 };
  assert.equal(displayArea({ areas }), null);
  for (const [key, label] of Object.entries({
    util: "Área útil",
    construida: "Área construída",
    total: "Área total",
    terreno: "Área do terreno",
  }))
    assert.deepEqual(displayArea({ areas: { ...areas, [key]: 55 } }), {
      value: 55,
      text: "55 m²",
      label,
    });
  assert.equal(
    displayArea({ areas: { ...areas, terreno: 25000 }, areaUnits: { terreno: "ha" } })?.text,
    "2,5 ha",
  );
  assert.equal(displayArea({ areas: { ...areas, terreno: 1400 }, areaUnits: { terreno: "m2" } })?.text, "1.400 m²");
  assert.equal(
    priceLabel({ operation: "aluguel", price: null, priceMode: "consulte" }),
    "Valor sob consulta",
  );
  assert.equal(
    priceLabel({ operation: "aluguel", price: null, priceMode: "fixo" }),
    "Valor não informado",
  );
});

test("slug, origem da busca e WhatsApp não trocam de canal", () => {
  for (const brand of ["cordial", "morar"] as const) {
    const item = { ...listing, reference: brand === "cordial" ? "1001" : "2001" };
    const base = brand === "cordial" ? "/site" : "/site-morar";
    const path = propertyPath(item, brand);
    assert.deepEqual(searchNavigationContext(path, base + "/buscar?pagina=2", brand), {
      brand,
      propertyId: id,
      path: base + "/buscar?pagina=2",
    });
    const origin = "https://" + SITE_PUBLIC_HOSTS[brand];
    const url = propertyUrl(item, origin, brand);
    assert.ok(url.startsWith(origin + "/imovel/"));
    const link = new URL(propertyWhatsapp(item, "5500000000000", url, true)!);
    assert.equal(
      link.searchParams.get("text"),
      "Olá! Gostaria de solicitar uma visita ao imóvel REF " + item.reference + ". " + url,
    );
  }
});
