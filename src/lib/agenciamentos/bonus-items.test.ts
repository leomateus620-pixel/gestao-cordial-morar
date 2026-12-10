import assert from "node:assert/strict";
import test from "node:test";
import {
  bonusItemCodeLabel,
  bonusItemTone,
  bonusMatchesSearch,
  describeBonusCompleteness,
  isEligibleSwapCandidate,
  previewBonusSwap,
  searchSwapCandidates,
  summarizeBonusItems,
} from "./bonus-items.ts";
import type {
  Agenciamento,
  AgenciamentoBonus,
  AgenciamentoBonusCandidate,
  AgenciamentoBonusItem,
} from "@/types/agenciamento";

function bonusItem(id: string, overrides: Partial<AgenciamentoBonusItem> = {}): AgenciamentoBonusItem {
  return {
    itemId: id,
    agenciamentoId: `ag-${id}`,
    placaInstalada: false,
    conta: true,
    motivos: [],
    validado: true,
    origem: "automatico",
    ...overrides,
  };
}

function agenciamento(id: string, overrides: Partial<Agenciamento> = {}): Agenciamento {
  return {
    id,
    tipoImovel: "casa",
    endereco: "Rua 1",
    imobiliaria: "ambas",
    finalidade: "venda",
    proprietarioNome: "Dono",
    proprietarioTelefone: "5555",
    corretorId: "c1",
    corretorNome: "Felipe",
    dataAgenciamento: "2026-10-05T12:00:00.000Z",
    origem: "indicacao",
    status: "em_andamento",
    checklist: {
      fotosHorizontal: true,
      fotosVertical: true,
      cadastradoMorar: true,
      cadastradoCordial: true,
      fotosDrive: true,
      placaInstalada: false,
      videoRealizado: false,
      validado: false,
    },
    criadoEm: "2026-10-05T12:00:00.000Z",
    atualizadoEm: "2026-10-05T12:00:00.000Z",
    ...overrides,
  };
}

test("chip mostra o código Cordial, o Morar, os dois ou 'Sem código'", () => {
  assert.equal(bonusItemCodeLabel({ codigoCordial: "1395", codigoMorar: "3394" }), "C 1395 · M 3394");
  assert.equal(bonusItemCodeLabel({ codigoCordial: "1395" }), "C 1395");
  assert.equal(bonusItemCodeLabel({ codigoMorar: "3394" }), "M 3394");
  assert.equal(bonusItemCodeLabel({ codigoCordial: " ", codigoMorar: "" }), "Sem código");
});

test("cor do chip: verde válido, âmbar aguardando validação, vermelho não conta", () => {
  assert.equal(bonusItemTone({ conta: true, validado: true }), "valido");
  assert.equal(bonusItemTone({ conta: true, validado: false }), "aguardando");
  assert.equal(bonusItemTone({ conta: false, validado: true }), "invalido");
});

test("Venda: 8 válidos e 4 placas; com 7 válidos fica incompleta e mostra '7/8 válidos · falta 1'", () => {
  const items = Array.from({ length: 8 }, (_, i) => bonusItem(String(i), { placaInstalada: i < 4 }));
  const full = summarizeBonusItems(items, "venda");
  assert.equal(full.incompleta, false);
  assert.equal(describeBonusCompleteness(full), "8/8 válidos");

  items[7] = bonusItem("7", { conta: false, motivos: ["Sem fotos verticais"] });
  const partial = summarizeBonusItems(items, "venda");
  assert.equal(partial.incompleta, true);
  assert.equal(describeBonusCompleteness(partial), "7/8 válidos · falta 1");
});

test("Venda com 8 válidos e só 3 placas continua incompleta", () => {
  const items = Array.from({ length: 8 }, (_, i) => bonusItem(String(i), { placaInstalada: i < 3 }));
  const summary = summarizeBonusItems(items, "venda");
  assert.equal(summary.incompleta, true);
  assert.equal(describeBonusCompleteness(summary), "8/8 válidos · falta 1 placa");
});

test("Aluguel: meta de 10 válidos, sem regra de placas", () => {
  const items = Array.from({ length: 10 }, (_, i) => bonusItem(String(i)));
  assert.equal(summarizeBonusItems(items, "aluguel").incompleta, false);
  assert.equal(describeBonusCompleteness(summarizeBonusItems(items.slice(0, 8), "aluguel")), "8/10 válidos · faltam 2");
});

test("elegível para troca: mesmo corretor, finalidade, mês, livre e válido", () => {
  const scope = {
    corretorId: "c1",
    categoria: "venda" as const,
    periodoRef: "2026-10-01",
    linkedIds: new Set(["preso"]),
    isAdmin: false,
  };
  assert.equal(isEligibleSwapCandidate(agenciamento("ok"), scope), true);
  assert.equal(isEligibleSwapCandidate(agenciamento("x", { corretorId: "c2" }), scope), false);
  assert.equal(isEligibleSwapCandidate(agenciamento("x", { finalidade: "aluguel" }), scope), false);
  assert.equal(isEligibleSwapCandidate(agenciamento("preso"), scope), false);
  assert.equal(isEligibleSwapCandidate(agenciamento("x", { status: "reprovado" }), scope), false);
  const semFotos = agenciamento("x");
  semFotos.checklist.fotosVertical = false;
  assert.equal(isEligibleSwapCandidate(semFotos, scope), false);

  const outroMes = agenciamento("x", { dataAgenciamento: "2026-09-20T12:00:00.000Z" });
  assert.equal(isEligibleSwapCandidate(outroMes, scope), false);
  assert.equal(isEligibleSwapCandidate(outroMes, { ...scope, isAdmin: true }), true);
});

test("prévia da troca: completa a bonificação e bloqueia quando tira uma das 4 placas", () => {
  const items = Array.from({ length: 8 }, (_, i) => bonusItem(String(i), { placaInstalada: i < 4 }));
  items[7] = bonusItem("7", { conta: false, motivos: ["Sem cadastro Morar"] });

  const fixed = previewBonusSwap(items, "venda", "7", { placaInstalada: false });
  assert.equal(fixed.validos, 8);
  assert.equal(fixed.incompleta, false);
  assert.equal(fixed.bloqueadaPorPlaca, false);

  const lostPlaque = previewBonusSwap(items, "venda", "0", { placaInstalada: false });
  assert.equal(lostPlaque.placas, 3);
  assert.equal(lostPlaque.bloqueadaPorPlaca, true);
  assert.equal(previewBonusSwap(items, "venda", "0", { placaInstalada: true }).bloqueadaPorPlaca, false);
});

test("buscas aceitam código Cordial, código Morar, endereço e corretor", () => {
  const candidates: AgenciamentoBonusCandidate[] = [
    { agenciamentoId: "a", codigoCordial: "1395", codigoMorar: "3394", enderecoCurto: "Rua José Bonifácio, 10", dataAgenciamento: "2026-10-05", placaInstalada: true, validado: true, mesmoCiclo: true },
    { agenciamentoId: "b", codigoCordial: "1401", codigoMorar: "3400", enderecoCurto: "Av. Brasil, 200", dataAgenciamento: "2026-10-06", placaInstalada: false, validado: false, mesmoCiclo: true },
  ];
  assert.deepEqual(searchSwapCandidates(candidates, "3400").map((c) => c.agenciamentoId), ["b"]);
  assert.deepEqual(searchSwapCandidates(candidates, "jose bonif").map((c) => c.agenciamentoId), ["a"]);
  assert.equal(searchSwapCandidates(candidates, "").length, 2);

  const bonus: AgenciamentoBonus = {
    id: "b1",
    corretorId: "c1",
    corretorNome: "Felipe",
    categoria: "venda",
    nivel: 1,
    listingsCount: 8,
    placasCount: 4,
    status: "pendente",
    conquistadoEm: "2026-10-20T12:00:00.000Z",
    detalhe: { meta: 8, validos: 1, placasValidas: 0, incompleta: true, trocas: [], itens: [bonusItem("1", { codigoCordial: "1395", codigoMorar: "3394" })] },
  };
  assert.equal(bonusMatchesSearch(bonus, "felipe"), true);
  assert.equal(bonusMatchesSearch(bonus, "1395"), true);
  assert.equal(bonusMatchesSearch(bonus, "3394"), true);
  assert.equal(bonusMatchesSearch(bonus, "9999"), false);
});
