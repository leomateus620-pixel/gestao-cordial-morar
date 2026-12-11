import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAddressNumber, type CreateImovelInput } from "@/lib/imoveis/imoveis.functions";
import { enqueuePropertySyncCore } from "@/lib/imoveis/publish.functions";
import {
  finalizePropertyAgencyCore,
  type FinalizePropertyAgencyInput,
} from "@/lib/agenciamentos/property-link.functions";
import { isFinalizeCompleted, resolveFinalizeAgencyBroker } from "@/lib/imoveis/registration-rules";
import { adApprovalInput, type AdApprovalInput, type AdApprovalReceipt } from "./registration-ad";
import { normalizeDestinations } from "@/lib/imoveis/destinations";

export type FinalizeRegistrationInput = {
  propertyId: string;
  review: AdApprovalInput;
  values: CreateImovelInput;
  reservationIds?: string[];
  /** Dados da etapa de agenciamento; ausente = só o automático na publicação. */
  agency?: Omit<FinalizePropertyAgencyInput, "propertyId"> | null;
  /** Destinos para publicar; vazio = só catálogo. */
  publishProviders?: string[];
};

export type StepStatus = "ok" | "skipped" | "error";
export type FinalizeRegistrationResult = {
  propertyId: string;
  agenciamentoId: string | null;
  steps: {
    save: StepStatus;
    codes: StepStatus;
    agency: StepStatus;
    publish: StepStatus;
  };
  messages: string[];
  /** Mesmo critério usado para marcar o cadastro como concluído. */
  completed: boolean;
  ad: { version: number; propertyRevision: number; approval: AdApprovalReceipt };
};

/**
 * Conclusão do cadastro numa única chamada idempotente: salva, confirma
 * códigos, registra o agenciamento, envia aos sites e só então marca o
 * cadastro como concluído. Repetir (duplo clique, retry, aba fechada) nunca
 * duplica imóvel, código, agenciamento nem envio.
 */
export const finalizePropertyRegistration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: FinalizeRegistrationInput) => {
    if (!data?.propertyId) throw new Error("Cadastro sem identificação.");
    adApprovalInput.parse(data.review);
    const descricao = (data.agency?.descricao ?? "").trim();
    if (descricao.length > 800) throw new Error("A descrição deve ter no máximo 800 caracteres.");
    return data;
  })
  .handler(async ({ data, context }): Promise<FinalizeRegistrationResult> => {
    const messages: string[] = [];
    const steps: FinalizeRegistrationResult["steps"] = {
      save: "ok",
      codes: "skipped",
      agency: "skipped",
      publish: "skipped",
    };

    // Número acima do limite dos sites nunca conclui o cadastro.
    assertAddressNumber(data.values.numero);
    if (!data.values.tipo?.trim())
      throw new Error("Preencha o tipo na etapa Destino e identificação.");
    const propertyId = data.propertyId;
    const providers = normalizeDestinations(data.publishProviders);
    const { approveRegistrationAd, adRpc } = await import("./registration-ad.server");
    let ad = await approveRegistrationAd(
      context,
      propertyId,
      {
        values: data.values,
        targets: providers,
        text: data.review.text,
      },
      data.review,
    );

    const { data: state } = await context.supabase
      .from("properties")
      .select("id, registration_completed_at, corretor_id, created_by, revision")
      .eq("id", propertyId)
      .maybeSingle();
    if (!state) throw new Error("Imóvel não encontrado ou sem permissão.");

    // 2) Códigos: confirmar reservas (idempotente). Códigos que faltarem são
    // atribuídos na publicação, como no painel.
    const ids = (data.reservationIds ?? []).filter(Boolean);
    if (ids.length) {
      const { reservationCommitError } = await import("./integrity-rules");
      const { data: resRows, error: readErr } = await context.supabase
        .from("provider_code_reservations")
        .select("id, status, property_id, reserved_by, code")
        .in("id", ids);
      const rows = (resRows ?? []) as Array<{
        id: string;
        status: string;
        property_id: string | null;
        reserved_by: string | null;
        code: string | null;
      }>;
      const problems = rows
        .map((r) => reservationCommitError(r, propertyId, context.userId))
        .filter(Boolean) as string[];
      if (readErr || rows.length !== ids.length || problems.length) {
        steps.codes = "error";
        messages.push(problems[0] ?? "Os códigos reservados não foram confirmados.");
        throw new Error(problems[0] ?? "Reserva de código inválida para este imóvel.");
      }
      const toCommit = rows.filter((r) => r.status === "reserved").map((r) => r.id);
      let error: { message: string } | null = null;
      if (toCommit.length) {
        const res = await context.supabase
          .from("provider_code_reservations")
          .update({
            status: "committed",
            property_id: propertyId,
            committed_at: new Date().toISOString(),
          })
          .in("id", toCommit)
          .eq("status", "reserved")
          .or(`property_id.is.null,property_id.eq.${propertyId}`)
          .select("id");
        error = res.error;
        if (!error && (res.data?.length ?? 0) !== toCommit.length) {
          error = { message: "Reserva alterada durante a confirmação." };
        }
      }
      steps.codes = error ? "error" : "ok";
      if (error)
        messages.push(
          "Os códigos reservados não foram confirmados; serão atribuídos na publicação.",
        );
    }

    // 3) Agenciamento da etapa do assistente (mesma chave idempotente).
    // Admin/secretária concluindo: corretor do imóvel ou criador corretor,
    // nunca quem clicou. Sem candidato, não cria e o cadastro fica pendente.
    let agenciamentoId: string | null = null;
    let agencyPending = false;
    let brokerId: string | null = null;
    if (data.agency) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const row = state as { corretor_id: string | null; created_by: string | null };
      const ids = [context.userId, row.created_by].filter(Boolean) as string[];
      const { data: roleRows } = await supabaseAdmin
        .from("user_roles")
        .select("user_id, role")
        .in("user_id", ids);
      const roleMap = new Map<string, string[]>();
      for (const r of (roleRows ?? []) as Array<{ user_id: string; role: string }>) {
        roleMap.set(r.user_id, [...(roleMap.get(r.user_id) ?? []), r.role]);
      }
      brokerId = resolveFinalizeAgencyBroker({
        actorId: context.userId,
        explicitCorretorId: data.agency.corretorId,
        propertyCorretorId: row.corretor_id,
        createdBy: row.created_by,
        rolesOf: (id) => roleMap.get(id) ?? [],
      });
      if (!brokerId) {
        agencyPending = true;
        steps.agency = "skipped";
        messages.push(
          "Agenciamento pendente: imóvel sem corretor definido. Defina o corretor e conclua de novo.",
        );
      }
    }
    if (data.agency && !agencyPending) {
      try {
        const saved = await finalizePropertyAgencyCore(context, {
          ...data.agency,
          corretorId: brokerId,
          descricao: (data.agency.descricao ?? "").trim(),
          propertyId,
        });
        agenciamentoId = saved.id;
        steps.agency = "ok";
      } catch (err) {
        steps.agency = "error";
        messages.push(`Agenciamento não registrado: ${(err as Error)?.message ?? "erro"}`);
      }
    }

    // A aprovação já fixou publish_targets para a marca d'água. As filas existentes
    // continuam responsáveis por preparar as fotos e sincronizar cada destino.
    if (providers.length) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      try {
        const { enqueueImageJobs } = await import("@/lib/imoveis/image-pipeline.server");
        const images = await enqueueImageJobs(supabaseAdmin, propertyId, { targets: providers });
        if (images.enqueued > 0) {
          const { kickOwnedMorarImageWorker } =
            await import("@/lib/morar-site/image-worker.server");
          await kickOwnedMorarImageWorker();
        }
      } catch (err) {
        // A fila persistente e o vigia recuperam fotos sem job.
        console.error("[finalize_images_deferred]", propertyId, (err as Error)?.message);
      }
    }
    try {
      const result = await enqueuePropertySyncCore(
        context,
        { propertyId, providers, action: "publish" },
        { version: ad.version, approvalId: ad.approval.id },
      );
      if (!result.registrationAd) throw new Error("Não foi possível confirmar o envio.");
      ad = result.registrationAd;
      steps.publish = result.partial ? "error" : providers.length ? "ok" : "skipped";
      if (ad.approval.pendingWithdrawals?.length) {
        messages.push("Há destino removido da revisão cuja retirada ainda está pendente.");
      }
      if (!agenciamentoId && result.agency) {
        if (result.agency.status === "created" || result.agency.status === "exists") {
          steps.agency = "ok";
          agencyPending = false;
        } else if (result.agency.reason) {
          messages.push(`Agenciamento pendente: ${result.agency.reason}`);
        }
      }
    } catch (err) {
      steps.publish = "error";
      messages.push(`Publicação não enviada: ${(err as Error)?.message ?? "erro"}`);
    }

    let completed = isFinalizeCompleted(steps, agencyPending);
    if (completed) {
      try {
        completed = await adRpc<boolean>("property_registration_ad_complete", {
          _property_id: propertyId,
          _actor: context.userId,
          _version: ad.version,
          _approval_id: ad.approval.id,
        });
      } catch {
        completed = false;
      }
      if (!completed) {
        steps.save = "error";
        messages.push(
          "A conclusão ficou pendente. Reabra o cadastro e confira a revisão e os destinos.",
        );
      }
    }

    if (completed && providers.length && ad.approval.integration === "own") {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      ad.approval.sends = await Promise.all(
        ad.approval.sends.map(async (send) => {
          const { data } = await supabaseAdmin
            .from(`${send.brand}_site_publications` as never)
            .select("state")
            .eq("property_id", propertyId)
            .maybeSingle();
          return {
            ...send,
            siteState: (data as { state?: string } | null)?.state ?? send.siteState,
          };
        }),
      );
    }

    return {
      propertyId,
      agenciamentoId,
      steps,
      messages,
      completed,
      ad,
    };
  });

export type IncompleteRegistration = {
  id: string;
  codigoCordial: string | null;
  codigoMorar: string | null;
  tipo: string | null;
  bairro: string | null;
  cidade: string | null;
  createdAt: string;
  createdBy: string | null;
  criadorNome: string | null;
  corretorNome: string | null;
  isDraft: boolean;
  hasPublication: boolean;
  hasAgenciamento: boolean;
};

/** Cadastros não concluídos (admin/secretária: todos; corretor: os próprios). */
export const listIncompleteRegistrations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<IncompleteRegistration[]> => {
    const { data, error } = await context.supabase.rpc("list_incomplete_registrations" as never);
    if (error) throw new Error(error.message);
    return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id),
      codigoCordial: (r.codigo_cordial as string) ?? null,
      codigoMorar: (r.codigo_morar as string) ?? null,
      tipo: (r.tipo as string) ?? null,
      bairro: (r.bairro as string) ?? null,
      cidade: (r.cidade as string) ?? null,
      createdAt: String(r.created_at),
      createdBy: (r.created_by as string) ?? null,
      criadorNome: (r.criador_nome as string) ?? null,
      corretorNome: (r.corretor_nome as string) ?? null,
      isDraft: Boolean(r.is_draft),
      hasPublication: Boolean(r.has_publication),
      hasAgenciamento: Boolean(r.has_agenciamento),
    }));
  });
