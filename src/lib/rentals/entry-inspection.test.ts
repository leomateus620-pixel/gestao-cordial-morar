import assert from "node:assert/strict";
import test from "node:test";
import {
  canReviewContractDocument,
  entryInspectionAction,
  entryInspectionGate,
} from "./entry-inspection";

const doc = (
  id: string,
  category: string,
  reviewedAt: string | null = null,
): { id: string; category: string; reviewedAt: string | null } => ({ id, category, reviewedAt });

test("contrato conferido permite anexar termo externo", () => {
  const gate = entryInspectionGate([doc("a", "contrato_aluguel", "2026-11-20T10:00:00Z")]);
  assert.equal(gate.unlocked, true);
  assert.equal(gate.reviewedDocumentId, "a");
  assert.equal(gate.missing, null);
});

test("sem conferência só bloqueia o anexo externo", () => {
  const gate = entryInspectionGate([doc("a", "contrato_aluguel")]);
  assert.equal(gate.unlocked, false);
  assert.equal(gate.missing, "not_reviewed");
  assert.deepEqual(
    entryInspectionAction({ contractId: "c1", existingInspectionId: null }),
    { kind: "start", contractId: "c1" },
  );
});

test("sem contrato anexado permite entrada nativa", () => {
  const gate = entryInspectionGate([doc("t", "termo_vistoria", "2026-11-20T10:00:00Z")]);
  assert.equal(gate.unlocked, false);
  assert.equal(gate.missing, "no_contract_document");
  assert.deepEqual(
    entryInspectionAction({ contractId: "c1", existingInspectionId: null }),
    { kind: "start", contractId: "c1" },
  );
});

test("conferência de outro tipo de documento não libera", () => {
  const gate = entryInspectionGate([
    doc("k", "checklist_aluguel", "2026-11-20T10:00:00Z"),
    doc("a", "contrato_aluguel"),
  ]);
  assert.equal(gate.unlocked, false);
  assert.equal(gate.missing, "not_reviewed");
});

test("a conferência mais recente é a exibida", () => {
  const gate = entryInspectionGate([
    doc("a", "contrato_aluguel", "2026-11-01T10:00:00Z"),
    doc("b", "contrato_aluguel", "2026-11-20T10:00:00Z"),
  ]);
  assert.equal(gate.reviewedDocumentId, "b");
  assert.equal(gate.reviewedAt, "2026-11-20T10:00:00Z");
});

test("vistoria de entrada já existente abre em vez de iniciar outra", () => {
  assert.deepEqual(
    entryInspectionAction({ contractId: "c1", existingInspectionId: "i1" }),
    { kind: "open", inspectionId: "i1" },
  );

});

test("só o contrato de aluguel pode ser marcado como conferido", () => {
  assert.equal(canReviewContractDocument("contrato_aluguel"), true);
  assert.equal(canReviewContractDocument("termo_vistoria"), false);
  assert.equal(canReviewContractDocument("outro"), false);
  assert.equal(canReviewContractDocument(null), false);
});
