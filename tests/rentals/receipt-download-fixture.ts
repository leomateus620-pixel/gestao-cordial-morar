import type { RentalContractFull } from "@/types/rental";
import { buildReceiptModel, defaultReceiptInput } from "../../src/lib/rentals/receipt-model";
import {
  checkReceiptValores,
  snapshotReceiptTenantHeader,
} from "../../src/lib/rentals/receipt-registration";
export const receiptDemoContractId = "60000000-0000-4000-8000-000000000001";

export const printedTenant = "Pessoa locatária de demonstração";
export const privateExpense = "Despesa exclusiva fictícia";
export const receiptCompanyTaxId = "00.000.000/0001-00";
export const receiptDemoContract = {
  id: receiptDemoContractId,
  brand: "ambas",
  valorMensal: 657.39,
  comissaoMensal: 65.74,
  diaVencimento: 10,
  tenant: { nome: printedTenant },
  property: {
    proprietarioNome: "Locador fictício",
    logradouro: "Rua Exemplo",
    numero: 10,
    cidade: "Município fictício",
  },
} as unknown as RentalContractFull;

export function receiptDemoSnapshot(
  brand: "cordial" | "morar",
  competencia: string,
  destination: "repassar" | "reter_boleto",
) {
  const input = {
    ...defaultReceiptInput(receiptDemoContract, competencia),
    brand,
    condominio: 263.08,
    condominioDestino: destination,
    observacao: "Referente ao mês integral",
    ajustesInquilino: [
      {
        id: "fundo",
        tipo: "desconto" as const,
        descricao: "Fundo de reserva",
        valor: 22.88,
        repassarProprietario: true,
      },
    ],
    ajustesProprietario: [
      {
        id: "reparo",
        tipo: "desconto" as const,
        descricao: privateExpense,
        valor: 19.3,
        comprovantePath: `${receiptDemoContractId}/recibos/comprovantes/${competencia}-123-abc.pdf`,
      },
    ],
  };
  const model = buildReceiptModel(receiptDemoContract, input);
  const valores = checkReceiptValores(
    receiptDemoContractId,
    competencia,
    {
      ...input,
      totalPagar: model.totalPagar,
      totalReceber: model.totalReceber,
      identificacaoViaLocatario: snapshotReceiptTenantHeader(model, receiptCompanyTaxId),
    },
    true,
  );
  return { valores, model };
}
