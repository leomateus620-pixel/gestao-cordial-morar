import { z } from "zod";
import { CONDOMINIO_DESTINOS } from "./condo-destination";
import {
  computeReceiptTotals,
  MAX_ADJUSTMENT_DESCRIPTION,
  MAX_ADJUSTMENTS_PER_SIDE,
  MAX_RENT_DESCRIPTION,
  receiptTitle,
  receiptViaRows,
  type ReceiptModel,
  validateReceiptAdjustments,
} from "./receipt-model";

const money = z.number().finite().min(0).max(99999999);
const kind = z.enum(["desconto", "acrescimo"]);
const text = z.string().max(MAX_ADJUSTMENT_DESCRIPTION);
export const COMPROVANTE_EXTENSIONS = ["pdf", "jpg", "jpeg", "png"] as const;
export const COMPROVANTE_MAX_BYTES = 5 * 1024 * 1024;

const headerText = z.string().max(600);
const tenantHeaderSchema = z
  .object({
    version: z.literal(1),
    owner: headerText,
    tenant: headerText,
    address: headerText,
    cnpj: z.string().max(40).nullable(),
    company: z.object({ name: headerText, site: headerText }).strict(),
    companyDetails: z
      .object({
        creci: headerText,
        address: headerText,
        city: headerText,
        phone: headerText,
      })
      .strict(),
  })
  .strict();

export function snapshotReceiptTenantHeader(
  { owner, tenant, address, company, companyDetails }: ReceiptModel,
  cnpj: string | null,
) {
  return tenantHeaderSchema.parse({
    version: 1,
    owner,
    tenant,
    address,
    cnpj,
    company: { name: company.name, site: company.site },
    companyDetails,
  });
}
export type TenantReceiptPdfModel = Omit<z.infer<typeof tenantHeaderSchema>, "version"> & {
  brand: ReceiptModel["brand"];
  title: string;
  vencimento: string;
  totalPagar: number;
  rows: Pick<ReturnType<typeof receiptViaRows>, "base" | "adjustments" | "rentNote">;
};

export const receiptValoresSchema = z
  .object({
    competencia: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    brand: z.enum(["cordial", "morar"]),
    aluguel: money,
    honorarios: money,
    condominio: money,
    condominioDestino: z.enum(CONDOMINIO_DESTINOS).optional(),
    iptu: money,
    iptuParcela: z.string().max(20),
    seguroFianca: money,
    observacao: z.string().max(MAX_RENT_DESCRIPTION),
    vencimento: z.string().max(10),
    totalPagar: z.number().finite(),
    totalReceber: z.number().finite(),
    identificacaoViaLocatario: tenantHeaderSchema.optional(),
    ajustesInquilino: z
      .array(
        z
          .object({
            id: z.string().min(1).max(80),
            tipo: kind,
            descricao: text,
            valor: z.number().finite(),
            repassarProprietario: z.boolean(),
            recorrenteId: z.string().uuid().optional(),
          })
          .strict(),
      )
      .max(MAX_ADJUSTMENTS_PER_SIDE)
      .optional(),
    ajustesProprietario: z
      .array(
        z
          .object({
            id: z.string().min(1).max(80),
            tipo: kind,
            descricao: text,
            valor: z.number().finite(),
            comprovantePath: z.string().max(240).optional(),
          })
          .strict(),
      )
      .max(MAX_ADJUSTMENTS_PER_SIDE)
      .optional(),
  })
  .strict();
export type ReceiptValores = z.infer<typeof receiptValoresSchema>;

export function comprovantePrefix(contractId: string, competencia: string) {
  return `${contractId}/recibos/comprovantes/${competencia}-`;
}
export function isValidComprovantePath(path: string, contractId: string, competencia: string) {
  const prefix = comprovantePrefix(contractId, competencia);
  if (!path.startsWith(prefix) || path.includes("..")) return false;
  return /^\d+-[a-f0-9-]+\.(pdf|jpg|jpeg|png)$/.test(path.slice(prefix.length));
}

/** Server-side check: never trust client totals or attachment paths. */
export function checkReceiptValores(
  contractId: string,
  competencia: string,
  raw: unknown,
  newEmission = false,
) {
  const valores = receiptValoresSchema.parse(raw);
  if (newEmission && valores.condominio > 0 && !valores.condominioDestino)
    throw new Error("Escolha o destino do condomínio.");
  if (valores.competencia !== competencia) throw new Error("Competência divergente.");
  validateReceiptAdjustments(valores);
  const totals = computeReceiptTotals(valores);
  if (totals.totalPagar < 0 || totals.totalReceber < 0)
    throw new Error("Os descontos não podem deixar o total negativo.");
  if (
    Math.round(totals.totalPagar * 100) !== Math.round(valores.totalPagar * 100) ||
    Math.round(totals.totalReceber * 100) !== Math.round(valores.totalReceber * 100)
  )
    throw new Error("Os totais do recibo não conferem. Revise os valores.");
  for (const a of valores.ajustesProprietario ?? [])
    if (a.comprovantePath && !isValidComprovantePath(a.comprovantePath, contractId, competencia))
      throw new Error("Comprovante inválido.");
  return { ...valores, totalPagar: totals.totalPagar, totalReceber: totals.totalReceber };
}

export const TENANT_RECEIPT_UNAVAILABLE =
  "Este recibo não tem os dados arquivados necessários para reproduzir a via do locatário.";

export function readTenantReceiptPdfModel(
  raw: unknown,
  competencia: string,
): TenantReceiptPdfModel | null {
  const result = receiptValoresSchema.safeParse(raw);
  if (
    !result.success ||
    result.data.competencia !== competencia ||
    !result.data.identificacaoViaLocatario ||
    !z.string().date().safeParse(result.data.vencimento).success
  )
    return null;
  const {
    identificacaoViaLocatario: { version: _version, ...header },
    brand,
    vencimento,
    totalPagar,
  } = result.data;
  const { base, adjustments, rentNote } = receiptViaRows(result.data, 0);
  const totalCents = [...base, ...adjustments].reduce(
    (sum, [, value]) => sum + Math.round(value * 100),
    0,
  );
  if (totalPagar < 0 || Math.round(totalPagar * 100) !== totalCents) return null;
  return {
    ...header,
    brand,
    title: receiptTitle(competencia),
    vencimento,
    totalPagar,
    rows: { base, adjustments, rentNote },
  };
}
