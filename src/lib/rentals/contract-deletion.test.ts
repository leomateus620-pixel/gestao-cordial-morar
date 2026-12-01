import assert from "node:assert/strict";
import test from "node:test";
import {
  DELETE_FORBIDDEN,
  DELETE_NOT_FOUND,
  deletionBlockReasons,
  friendlyActionError,
  needsReinforcedConfirmation,
  parseDeletionImpact,
  translateDeletionError,
} from "./contract-deletion";
import { findDuplicateRentals, rentalPropertyKey } from "./duplicate-check";

const base = { found: true, allowed: true, is_admin: false, blocks: [], documents: 1, emissions: 0, open_inspections: 1, signed_inspections: 0 };

test("vistoria em andamento não bloqueia", () => {
  assert.deepEqual(deletionBlockReasons(parseDeletionImpact(base)), []);
});
for (const b of ["boleto", "nfse", "nota_fiscal", "repasse"]) {
  test(`${b} bloqueia com sugestão de Encerrar`, () => {
    const r = deletionBlockReasons(parseDeletionImpact({ ...base, blocks: [b] }));
    assert.equal(r.length, 1);
    assert.match(r[0]!, /Encerrar contrato/);
  });
}
test("vistoria com termo: bloqueia secretária; admin precisa de confirmação reforçada", () => {
  const sec = parseDeletionImpact({ ...base, signed_inspections: 1, blocks: ["vistoria_registrada"] });
  assert.match(deletionBlockReasons(sec)[0]!, /só a administração/);
  const adm = parseDeletionImpact({ ...base, is_admin: true, signed_inspections: 1 });
  assert.deepEqual(deletionBlockReasons(adm), []);
  assert.equal(needsReinforcedConfirmation(adm), true);
});
test("perfil sem permissão e pasta inexistente", () => {
  assert.deepEqual(deletionBlockReasons(parseDeletionImpact({ ...base, allowed: false })), [DELETE_FORBIDDEN]);
  assert.deepEqual(deletionBlockReasons(parseDeletionImpact({ found: false })), [DELETE_NOT_FOUND]);
});
test("erros do banco viram português sem texto técnico", () => {
  assert.equal(translateDeletionError({ code: "42501", message: "permission denied" }), DELETE_FORBIDDEN);
  assert.equal(translateDeletionError({ code: "P0002", message: "rental_delete:not_found" }), DELETE_NOT_FOUND);
  assert.match(translateDeletionError({ code: "23503", message: 'violates foreign key "inspections_rental_contract_id_fkey"' }), /preservados/);
  assert.match(translateDeletionError({ message: "rental_delete:blocked:boleto,repasse" }), /boleto.*repasse.*Encerrar/s);
  assert.doesNotMatch(translateDeletionError({ message: "syntax error at or near" }), /syntax/);
  assert.equal(friendlyActionError(new TypeError("Failed to fetch"), "x"), "x");
  assert.equal(friendlyActionError(new Error('{"code":"23503"}'), "x"), "x");
});
test("duplicidade ignora maiúsculas, acentos, prefixo e formato do bairro", () => {
  assert.equal(
    rentalPropertyKey({ logradouro: "Rua José Bonifácio", numero: "1723", bairro: "Central/Balneária" }),
    rentalPropertyKey({ logradouro: "jose bonifacio", numero: " 1723 ", bairro: "central balnearia" }),
  );
  const cand = { id: "c1", brand: "morar", status: "ativo", logradouro: "R. José Bonifácio", numero: "1723", bairro: "Central - Balneária", tenantNames: ["ANA PAULA"] };
  const probe = { brand: "morar", logradouro: "Rua Jose Bonifacio", numero: "1723", bairro: "Central/Balneária", tenantNames: ["Ana Paula"] };
  assert.deepEqual(findDuplicateRentals(probe, [cand]).map((c) => c.id), ["c1"]);
  assert.equal(findDuplicateRentals({ ...probe, brand: "cordial" }, [cand]).length, 0);
  assert.equal(findDuplicateRentals({ ...probe, tenantNames: ["Outra Pessoa"] }, [cand]).length, 0);
  assert.equal(findDuplicateRentals({ ...probe, numero: "1724" }, [cand]).length, 0);
});
