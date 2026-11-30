import { expect, it } from "vitest";
import { buildReceiptModel, defaultReceiptInput, receiptViaRows } from "./receipt-model";
import { checkReceiptValores } from "./receipt-registration";
import { buildPayoutLines, sumLines } from "./payout-model";
import { tenantTotal, tenantTotalSourceFor } from "./tenant-total";
import type { RentalContractFull } from "@/types/rental";

const contract = {
  valorMensal: 657.39,
  comissaoMensal: 65.74,
  diaVencimento: 10,
  brand: "ambas",
  tenant: { nome: "Pessoa fictícia" },
  property: { apelido: "Imóvel fictício", proprietarioNome: "Proprietário fictício" },
} as RentalContractFull;
const competence = "2026-11";
const recurring = [
  {
    id: "60000000-0000-4000-8000-000000000001",
    tipo: "desconto" as const,
    descricao: "Fundo de reserva",
    valor: 22.88,
    repassarProprietario: true,
    inicioCompetencia: competence,
    fimCompetencia: null,
    ativo: true,
  },
];
const input = () => ({
  ...defaultReceiptInput(contract, competence, recurring),
  condominio: 263.08,
});
const contractId = "70000000-0000-4000-8000-000000000001";

it.each(["cordial", "morar"] as const)(
  "reconcilia boleto, vias, servidor e repasse da %s",
  (brand) => {
    for (const destination of ["repassar", "reter_boleto"] as const) {
      const values = { ...input(), brand, condominioDestino: destination };
      const model = buildReceiptModel(contract, values);
      const retained = destination === "reter_boleto";
      const totalOwner = retained ? 568.77 : 831.85;
      expect(model.totalPagar).toBe(897.59);
      expect(model.totalReceber).toBe(totalOwner);
      const snapshot = { ...values, totalPagar: model.totalPagar, totalReceber: totalOwner };
      expect(checkReceiptValores(contractId, competence, snapshot, true)).toMatchObject(snapshot);
      expect(() =>
        checkReceiptValores(
          contractId,
          competence,
          { ...snapshot, totalReceber: totalOwner + 0.01 },
          true,
        ),
      ).toThrow("totais");
      const tenant = receiptViaRows(model, 0);
      const owner = receiptViaRows(model, 1);
      const agency = receiptViaRows(model, 2);
      expect(tenant.base).toContainEqual(["Condomínio", 263.08]);
      expect(tenant.condominioRetido).toBe(0);
      expect(owner.base.some(([label]) => label === "Condomínio")).toBe(!retained);
      expect(owner.condominioRetido).toBe(retained ? 263.08 : 0);
      expect(agency.condominioRetido).toBe(owner.condominioRetido);
      expect(
        Math.round([...owner.base, ...owner.adjustments].reduce((a, [, v]) => a + v, 0) * 100),
      ).toBe(Math.round(totalOwner * 100));
      expect(
        sumLines(
          buildPayoutLines({
            aluguelCentavos: 65739,
            honorariosCentavos: 6574,
            condominioCentavos: 26308,
            condominioDestino: destination,
            ajustesInquilino: [{ ...recurring[0], valorCentavos: 2288 }],
          }),
        ),
      ).toBe(Math.round(totalOwner * 100));
      expect(
        tenantTotal(tenantTotalSourceFor(contract, competence, { receiptValores: snapshot }))
          .totalCentavos,
      ).toBe(89759);
    }
  },
);

it("mantém legado, omite condomínio zerado e impede total negativo sem expor comprovante", () => {
  const { condominioDestino: _legacy, ...historical } = input();
  expect(
    checkReceiptValores(contractId, competence, {
      ...historical,
      totalPagar: 897.59,
      totalReceber: 831.85,
    }).totalReceber,
  ).toBe(831.85);
  expect(() =>
    checkReceiptValores(
      contractId,
      competence,
      { ...historical, totalPagar: 897.59, totalReceber: 831.85 },
      true,
    ),
  ).toThrow("destino");
  const zero = buildReceiptModel(contract, {
    ...historical,
    condominio: 0,
    condominioDestino: "reter_boleto",
  });
  expect(zero.condominioRetido).toBe(0);
  expect(receiptViaRows(zero, 0).base).not.toContainEqual(["Condomínio", 0]);
  const adjustment = {
    id: "reparo",
    tipo: "desconto" as const,
    descricao: "Reparo fictício",
    valor: 1,
    comprovantePath: `${contractId}/recibos/comprovantes/${competence}-123-a1.pdf`,
  };
  const values = {
    ...input(),
    condominioDestino: "reter_boleto" as const,
    ajustesProprietario: [adjustment],
  };
  const model = buildReceiptModel(contract, values);
  expect(receiptViaRows(model, 0).adjustments).toHaveLength(1);
  expect(JSON.stringify(receiptViaRows(model, 0))).not.toContain("Reparo");
  expect(JSON.stringify(receiptViaRows(model, 1))).not.toContain(adjustment.comprovantePath);
  expect(
    checkReceiptValores(
      contractId,
      competence,
      { ...values, totalPagar: 897.59, totalReceber: 567.77 },
      true,
    ).totalReceber,
  ).toBe(567.77);
  expect(() =>
    buildReceiptModel(contract, {
      ...values,
      ajustesProprietario: [{ ...adjustment, valor: 569 }],
    }),
  ).toThrow("negativo");
});
