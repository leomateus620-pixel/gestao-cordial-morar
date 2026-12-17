import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultSearch } from "../../src/lib/cordial-site/contract";
import { recommendationFilters } from "../../src/lib/cordial-site/recommendation-filters";
import { audienceEventSchema } from "../../src/lib/site-audience/contract";

const facets = {
  types: [{ value: "Casa", count: 1 }],
  cities: [{ value: "Santa Rosa", count: 1 }],
  districts: [{ value: "Centro", city: "Santa Rosa", count: 1 }],
  stages: [],
  total: 1,
};
const search = {
  ...defaultSearch,
  tipo: "Casa",
  finalidade: "venda" as const,
  bairro: "Centro",
  precoMin: 200000,
  precoMax: 300000,
};
test("filters only carry catalog criteria, never arbitrary strings or layout changes", () => {
  const parsed = recommendationFilters(search, facets);
  assert.equal(parsed?.precoMax, 300000);
  assert.equal(parsed?.precoMin, 200000);
  assert.equal(parsed?.bairro, "Centro");
  assert.deepEqual(
    recommendationFilters(
      { ...search, pagina: 8, visualizacao: "lista", ordem: "area_desc" },
      facets,
    ),
    parsed,
  );
  for (const key of ["q", "referencia", "tipo", "estagio", "cidade", "bairro"]) {
    assert.equal(recommendationFilters({ ...search, [key]: "texto digitado" }, facets), null);
  }
});
test("audience accepts only bounded placement events without intent, selection or identity data", () => {
  const base = { id: crypto.randomUUID(), page: "search", placement: "suggestion_auto" };
  for (const kind of ["recommendation_shown", "recommendation_open", "recommendation_dismiss"]) {
    const event = { ...base, kind };
    assert.equal(audienceEventSchema.safeParse(event).success, true);
    for (const data of [
      { placement: "card" },
      { filters: search },
      { selectionId: crypto.randomUUID() },
      { ip: "x" },
      { text: "x" },
    ]) {
      assert.equal(audienceEventSchema.safeParse({ ...event, ...data }).success, false);
    }
  }
});
