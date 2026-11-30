import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { assertRentalWorkflowAccess } from "./entry-inspection.server";
import { isPrivateReceiptPath, receiptDownloadFileName } from "./receipt-download";
import { readTenantReceiptPdfModel, TENANT_RECEIPT_UNAVAILABLE } from "./receipt-registration";

type Client = SupabaseClient<Database>;
export type ReceiptDownloadScope = {
  emissionId: string;
  contractId: string;
  competencia: string;
};

async function readAuthorizedReceipt(sb: Client, userId: string, scope: ReceiptDownloadScope) {
  await assertRentalWorkflowAccess(sb, scope.contractId);
  const { data: row, error } = await sb
    .from("rental_emissions")
    .select("file_path,valores")
    .eq("id", scope.emissionId)
    .eq("contract_id", scope.contractId)
    .eq("competencia", scope.competencia)
    .eq("tipo", "recibo")
    .eq("status", "emitido")
    .maybeSingle();
  if (error || !row) throw new Error("Recibo indisponível nesta locação e competência.");

  const values = row.valores;
  const brand =
    values && typeof values === "object" && !Array.isArray(values) ? values.brand : null;
  if (brand === "cordial" || brand === "morar") {
    const [admin, agency] = await Promise.all([
      sb.rpc("has_role", { _user_id: userId, _role: "admin" }),
      sb.rpc("current_user_has_notification_agency_access", { _agency: brand }),
    ]);
    if (admin.error || agency.error || (!admin.data && !agency.data))
      throw new Error("Recibo indisponível para esta imobiliária.");
  }
  return row;
}

export async function readTenantReceiptDownload(
  sb: Client,
  userId: string,
  scope: ReceiptDownloadScope,
) {
  const row = await readAuthorizedReceipt(sb, userId, scope);
  const model = readTenantReceiptPdfModel(row.valores, scope.competencia);
  if (!model) throw new Error(TENANT_RECEIPT_UNAVAILABLE);
  return model;
}

export async function readInternalReceiptDownload(
  sb: Client,
  userId: string,
  scope: ReceiptDownloadScope,
) {
  const row = await readAuthorizedReceipt(sb, userId, scope);
  if (!isPrivateReceiptPath(row.file_path, scope.contractId))
    throw new Error("O PDF original não está disponível no armazenamento privado da locação.");
  const { data, error } = await sb.storage.from("rental-documents").download(row.file_path);
  if (error || !data || (await data.slice(0, 5).text()) !== "%PDF-")
    throw new Error("Não foi possível baixar o PDF original.");
  return new Response(data, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Recibo.pdf"; filename*=UTF-8''${encodeURIComponent(receiptDownloadFileName(scope.competencia, "interno"))}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
