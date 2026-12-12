import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSearchWith } from "@tanstack/react-router";
import { defaultSearch } from "../../src/lib/cordial-site/contract";
import { normalizeHomeFields } from "../../src/lib/cordial-site/document-search";
import { requestedSiteSearch } from "../../src/lib/cordial-site/search-settings";

for (const referencia of ["3455", "001459", "A-002", "true", "9007199254740993"]) {
  test("GET da capa preserva código e facetas sem novo redirecionamento " + referencia, () => {
    const data = new FormData();
    for (const [key, value] of Object.entries({
      regiao: "Santa Rosa|Bairro Timbaúva",
      finalidade: "aluguel",
      tipo: "",
      precoMax: "1700.00",
      referencia,
    }))
      data.set(key, value);
    const { ordem: _, ...defaults } = defaultSearch;
    normalizeHomeFields(data, defaults);
    const raw = parseSearchWith(JSON.parse)(
      "?" + new URLSearchParams(Object.fromEntries(data) as Record<string, string>),
    );
    const criteria = requestedSiteSearch(raw);
    assert.equal(criteria.referencia, referencia);
    assert.equal(criteria.cidade, "Santa Rosa");
    assert.equal(criteria.bairro, "Bairro Timbaúva");
    assert.equal(criteria.precoMax, 1700);
    assert.equal(criteria.ordem, undefined);
    assert.equal(criteria.tipo, undefined);
    assert.equal(criteria.exata, "sim");
    assert.equal(data.has("regiao"), false);
  });
}
