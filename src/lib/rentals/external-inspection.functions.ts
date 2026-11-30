import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  assertRentalWorkflowAccess,
  loadContractEntryInspectionState,
} from "./entry-inspection.server";
import { RENTAL_DOCUMENT_BUCKET } from "./external-inspection";

const uuid = z.string().uuid();
const contractInput = z.object({ contractId: uuid });
const confirmationInput = contractInput.extend({
  kind: z.enum(["entrada", "saida"]),
  contractRevision: z.string().min(1).max(100),
  inspectionId: uuid.nullable(),
  revision: z.number().int().positive().nullable(),
  inspectedOn: z.string().date().nullable(),
  sourceId: uuid.optional(),
});

function isContractObject(contractId: string, path: string) {
  return path.startsWith(`${contractId}/`) && !path.includes("..");
}

export const previewRentalInspectionAttachment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw: unknown) => contractInput.extend({ sourceId: uuid }).parse(raw))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertRentalWorkflowAccess(sb, data.contractId);
    const { data: source, error } = await sb
      .from("rental_contract_documents")
      .select("file_path")
      .eq("id", data.sourceId)
      .eq("contract_id", data.contractId)
      .eq("category", "termo_vistoria")
      .maybeSingle();
    if (error || !source || !isContractObject(data.contractId, source.file_path))
      throw new Error("Anexo indisponível neste aluguel.");
    const { data: signed } = await sb.storage
      .from(RENTAL_DOCUMENT_BUCKET)
      .createSignedUrl(source.file_path, 120);
    if (!signed) throw new Error("O anexo precisa ter uma cópia privada em Anexos.");
    return signed.signedUrl;
  });

export const confirmRentalExternalInspection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((form: FormData) => {
    if (!(form instanceof FormData)) throw new Error("Selecione o PDF da vistoria.");
    const data = confirmationInput.parse(JSON.parse(String(form.get("confirmation"))));
    const file = form.get("file");
    if (data.sourceId ? file !== null : !(file instanceof Blob))
      throw new Error("Selecione um PDF ou um anexo já existente.");
    return { ...data, file: file as File | null };
  })
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const state = await loadContractEntryInspectionState(sb, data.contractId);
    const current = data.kind === "entrada" ? state.entryExternalTerm : state.exitExternalTerm;
    if (!current && (!state.unlocked || (data.kind === "saida" && !state.exitUnlocked)))
      throw new Error("Confira o contrato e conclua a entrada antes de anexar o termo de saída.");
    const target = data.kind === "entrada" ? state.entryImport : state.exitImport;
    if (
      !current &&
      (target?.id !== (data.inspectionId ?? undefined) ||
        target?.revision !== (data.revision ?? undefined) ||
        state.contractRevision !== data.contractRevision)
    )
      throw new Error("O aluguel ou a vistoria mudou. Atualize a tela e confira de novo.");
    if (!current && target?.finalized)
      throw new Error(
        "Já existe um termo registrado. Abra a versão atual e procure a administração.",
      );
    const { data: agencies, error: agencyError } = await sb
      .from("user_agencies")
      .select("agency")
      .eq("user_id", context.userId);
    if (agencyError) throw new Error("Não foi possível confirmar a imobiliária.");
    const agency =
      state.brand === "ambas"
        ? ((target?.agency === "cordial" || target?.agency === "morar"
            ? target.agency
            : state.modelBrand) ??
          (agencies?.some((a) => a.agency === "cordial")
            ? "cordial"
            : agencies?.some((a) => a.agency === "morar")
              ? "morar"
              : "cordial"))
        : state.brand;
    const { data: roles, error: roleError } = await sb
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (
      roleError ||
      (!roles?.some((r) => r.role === "admin") && !agencies?.some((a) => a.agency === agency))
    )
      throw new Error("Sem acesso à imobiliária do termo.");

    const { readExternalInspectionPdf } = await import("./external-inspection.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const store = supabaseAdmin.storage.from(RENTAL_DOCUMENT_BUCKET);
    let file: Blob;
    let fileName: string;
    let sourcePath: string | undefined;
    if (data.sourceId) {
      const { data: source, error } = await sb
        .from("rental_contract_documents")
        .select("file_path,file_name")
        .eq("id", data.sourceId)
        .eq("contract_id", data.contractId)
        .eq("category", "termo_vistoria")
        .maybeSingle();
      if (error || !source || !isContractObject(data.contractId, source.file_path))
        throw new Error("Selecione um termo externo deste aluguel.");
      const { data: stored } = await sb.storage
        .from(RENTAL_DOCUMENT_BUCKET)
        .download(source.file_path);
      if (!stored) throw new Error("O anexo precisa ter uma cópia privada em Anexos.");
      file = stored;
      fileName = source.file_name;
      sourcePath = source.file_path;
    } else {
      file = data.file!;
      fileName = data.file!.name;
    }
    const { bytes, sha } = await readExternalInspectionPdf(file);
    const path = sourcePath ?? `${data.contractId}/vistorias-externas/${data.kind}-${sha}.pdf`;
    if (current && (current.inspectedOn !== data.inspectedOn || !current.available))
      throw new Error(
        "Já existe um termo conferido. Abra a versão atual e procure a administração.",
      );
    if (current) {
      const { data: match } = await sb
        .from("inspection_documents")
        .select("id")
        .eq("inspection_id", current.inspectionId)
        .eq("version", current.version)
        .eq("sha256", sha)
        .eq("storage_path", path)
        .maybeSingle();
      if (match) return { id: current.inspectionId, version: current.version };
      throw new Error(
        "Já existe um termo conferido. Abra a versão atual e procure a administração.",
      );
    }
    if (!sourcePath) {
      const { error } = await store.upload(path, bytes, {
        contentType: "application/pdf",
        upsert: false,
      });
      if (error) {
        const { data: stored } = await store.download(path);
        if (!stored || (await readExternalInspectionPdf(stored)).sha !== sha)
          throw new Error("O PDF não pôde ser guardado. Tente novamente.");
      }
    }
    const { data: result, error } = await supabaseAdmin.rpc(
      "rental_confirm_external_inspection" as never,
      {
        p_actor: context.userId,
        p_contract: data.contractId,
        p_kind: data.kind,
        p_agency: agency,
        p_expected_id: data.inspectionId,
        p_expected_revision: data.revision,
        p_contract_revision: data.contractRevision,
        p_source: data.sourceId ?? null,
        p_path: path,
        p_name: fileName.trim().slice(0, 180) || "Termo de vistoria.pdf",
        p_size: bytes.byteLength,
        p_sha: sha,
        p_inspected_on: data.inspectedOn,
      } as never,
    );
    if (error)
      throw new Error(
        error.code === "23505"
          ? "O PDF já está vinculado a uma vistoria. Confira o documento e o tipo selecionados."
          : error.message,
      );
    const confirmed = result as { id: string; version: number };
    const { data: visible } = await sb
      .from("inspection_documents")
      .select("id")
      .eq("inspection_id", confirmed.id)
      .eq("version", confirmed.version)
      .maybeSingle();
    if (!visible)
      throw new Error(
        "Ainda não foi possível consultar o termo. Atualize a tela e tente novamente.",
      );
    return confirmed;
  });
