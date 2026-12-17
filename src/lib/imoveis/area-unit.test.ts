import assert from "node:assert/strict";
import { test } from "node:test";
import { areaFromM2, areaToM2, formatArea, normalizeAreaUnit, parseAreaUnit, pickMainArea } from "./area-unit";

test("hectare é gravado em m² e reabre no valor digitado", () => {
  assert.equal(areaToM2(2.5, "ha"), 25000);
  assert.equal(areaFromM2(25000, "ha"), 2.5);
  for (const typed of [38.8, 6.9, 2.4, 10.2, 0.0345, 13]) {
    assert.equal(areaFromM2(areaToM2(typed, "ha"), "ha"), typed);
  }
  assert.equal(areaToM2(38.8, "ha"), 388000);
});

test("m² e unidade vazia não convertem", () => {
  assert.equal(areaToM2(180, "m2"), 180);
  assert.equal(areaToM2(1400.5, null), 1400.5);
  assert.equal(areaFromM2(1400.5, undefined), 1400.5);
  assert.equal(areaToM2(null, "ha"), null);
  assert.equal(areaFromM2(undefined, "ha"), null);
});

test("formatação pt-BR com a unidade", () => {
  assert.equal(formatArea(1400, "m2"), "1.400 m²");
  assert.equal(formatArea(25000, "ha"), "2,5 ha");
  assert.equal(formatArea(388000, "ha"), "38,8 ha");
  assert.equal(formatArea(345, "ha"), "0,0345 ha");
  assert.equal(formatArea(130000, "ha"), "13 ha");
  assert.equal(formatArea(62.456, null), "62,46 m²");
  assert.equal(formatArea(180), "180 m²");
  assert.equal(formatArea(180, ""), "180 m²");
  assert.equal(formatArea(180, "m²"), "180 m²");
  assert.equal(formatArea(null, "ha"), null);
});

test("unidade: leitura tolerante e gravação estrita", () => {
  assert.equal(normalizeAreaUnit("HA"), "ha");
  assert.equal(normalizeAreaUnit("hectares"), "ha");
  assert.equal(normalizeAreaUnit("acre"), "m2");
  assert.equal(parseAreaUnit(""), null);
  assert.equal(parseAreaUnit(null), null);
  assert.equal(parseAreaUnit("ha"), "ha");
  assert.throws(() => parseAreaUnit("m²"), /inválida/);
  assert.throws(() => parseAreaUnit("acre"), /inválida/);
});

test("área principal segue a ordem útil, total, construída, terreno", () => {
  assert.deepEqual(pickMainArea({ terreno: 25000, terrenoUnit: "ha", construida: 180, construidaUnit: "m2" }), {
    value: 180,
    unit: "m2",
    tipo: "Construída",
  });
  assert.deepEqual(pickMainArea({ terreno: 25000, terrenoUnit: "ha" }), { value: 25000, unit: "ha", tipo: "Terreno" });
  assert.deepEqual(pickMainArea({ util: 62, total: 90 }), { value: 62, unit: "m2", tipo: "Útil" });
  assert.equal(pickMainArea({ util: null }), null);
});

test("anúncio do cadastro mostra hectares e mantém o formato das áreas em m²", async () => {
  const { publicAdFacts, emptyAdExtras } = await import("./registration-ad");
  const facts = publicAdFacts(
    { operacao: "venda", areaTerreno: 25000, areaTerrenoUnidade: "ha", areaConstruida: 180, areaConstruidaUnidade: "m2" },
    emptyAdExtras,
  );
  assert.deepEqual(JSON.parse(JSON.stringify(facts.areas)), [
    { id: "construida", label: "Área construída", value: 180 },
    { id: "terreno", label: "Área do terreno", value: 25000, unit: "ha" },
  ]);
});
