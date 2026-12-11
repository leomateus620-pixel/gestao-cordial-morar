import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { AdContext } from "./registration-ad.server";
import type { Database } from "@/integrations/supabase/types";
import {
  IMOBI_PROVIDER_KEYS,
  isImobiProvider,
  type ImobiProvider,
} from "@/lib/imobibrasil/providers";

export type SyncAction =
  | "publish"
  | "update"
  | "unpublish"
  | "delete"
  | "reconcile"
  /** Somente fotos: caminho independente da trava de alteração cadastral. */
  | "media_sync";

export type PublicationStatusView = {
  provider: ImobiProvider;
  enabled: boolean;
  status: string;
  externalPropertyId: string | null;
  externalReference: string;
  externalPublicUrl: string | null;
  lastSyncedAt: string | null;
  lastVerifiedAt: string | null;
  lastErrorMessage: string | null;
  activeJob: {
    id: string;
    action: string;
    status: string;
    attempts: number;
    errorCategory: string | null;
    nextRunAt: string | null;
  } | null;
  /** Categoria do último erro (config = bloqueado por pausa/credencial). */
  lastErrorCategory: string | null;
  /** Pausa real compartilhada da conta após resposta 429. */
  rateLimitedUntil: string | null;
  /** Estado só das fotos, independente do cadastro. */
  media: {
    status: string | null;
    desiredRevision: number | null;
    confirmedRevision: number | null;
    orderGuarantee: string | null;
    expectedCount: number | null;
    syncedCount: number | null;
    failedCount: number | null;
    remoteCount: number | null;
    lastSyncedAt: string | null;
    lastVerifiedAt: string | null;
    noProgressRuns: number;
    attentionReason: string | null;
  };
  /** Cadastro por destino: revisão salva aqui x confirmada no site. */
  cadastro: {
    localRevision: number | null;
    savedAt: string | null;
    confirmedRevision: number | null;
    divergent: string[];
    unverifiable: string[];
    conflictCount: number;
  };
  /** Características por destino, separadas do cadastro. */
  characteristics: { syncedAt: string | null; incomplete: boolean; count: number };
  /** Conferência da referência no site: quantos anúncios respondem por ela. */
  remote: {
    createState: string | null;
    createAbsentChecks: number;
    createAmbiguousAt: string | null;
    createFirstRequestedAt: string | null;
    matchCount: number | null;
    matchIds: string[];
    checkedAt: string | null;
  };
};

function sanitizeProviders(input: unknown): ImobiProvider[] {
  const list = Array.isArray(input) ? input : [];
  const filtered = list.filter(isImobiProvider);
  return Array.from(new Set(filtered));
}

/** Escopo do usuário: admin publica em ambos; demais apenas nas carteiras vinculadas. */


export type EnqueueSyncInput = {
  propertyId: string;
  providers: string[];
  action?: SyncAction;
  /** Revisão do imóvel que o usuário estava vendo ao clicar. */
  expectedRevision?: number | null;
};

type PublicationProperty = Pick<
  Database["public"]["Tables"]["properties"]["Row"],
  | "id"
  | "revision"
  | "is_draft"
  | "archived_at"
  | "removal_state"
  | "source"
  | "registration_completed_at"
> & { registration_ad: boolean };

type RegistrationAdDispatch = { version: number; approvalId: string };

async function publicationAgency(
  propertyId: string,
  userId: string,
  providers: ImobiProvider[],
): Promise<{ status: string; reason?: string }> {
  try {
    const { ensureAutoAgency } = await import("@/lib/imoveis/registration.server");
    return await ensureAutoAgency({ propertyId, publisherId: userId, providers });
  } catch (err) {
    console.error("[auto-agency] falhou", propertyId, (err as Error)?.message);
    return { status: "error", reason: (err as Error)?.message };
  }
}

export async function enqueuePropertySyncCore(
  context: AdContext,
  data: EnqueueSyncInput,
  registration?: RegistrationAdDispatch,
) {
  const providers = sanitizeProviders(data.providers);
  if (!providers.length && !registration)
    throw new Error("Selecione ao menos um destino de publicação.");
  const action: SyncAction = data.action ?? "publish";
  const { assertProviderScope, kickWorker } = await import("@/lib/imoveis/sync-helpers.server");
  if (!registration)
    await assertProviderScope(context.supabase as never, context.userId, providers);

  const { data: property, error: propertyError } = await context.supabase
    .from("properties")
    .select(
      "id, revision, is_draft, archived_at, removal_state, source, registration_completed_at, registration_ad",
    )
    .eq("id", data.propertyId)
    .maybeSingle<PublicationProperty>();
  if (propertyError) throw new Error(propertyError.message);
  if (!property) throw new Error("Imóvel não encontrado.");
  if (
    !registration &&
    (action === "publish" || action === "update") &&
    (property.is_draft || property.registration_ad) &&
    property.source === "gestao_cordial" &&
    !property.registration_completed_at
  ) {
    throw new Error("Abra Continuar cadastro para revisar e aprovar o anúncio.");
  }
  if (
    (action === "publish" || action === "update") &&
    (property.archived_at ||
      property.removal_state === "pending_archive" ||
      property.removal_state === "archived")
  ) {
    throw new Error("Imóvel arquivado: reative o cadastro antes de publicar novamente.");
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  if (!["publish", "update", "unpublish", "delete"].includes(action)) {
    throw new Error("Ação de publicação inválida.");
  }
  const { imobiIntegrationEnabled } = await import("@/lib/imobibrasil/integration-switch");
  if (registration) {
    const { adRpc } = await import("./registration-ad.server");
    const { buildExternalReference } = await import("@/lib/imobibrasil/serializers");
    const { version, propertyRevision, approval } = await adRpc<{
      version: number;
      propertyRevision: number;
      approval: import("./registration-ad").AdApprovalReceipt;
    }>("property_registration_ad_request", {
      _property_id: property.id,
      _actor: context.userId,
      _version: registration.version,
      _approval_id: registration.approvalId,
      _external_reference: imobiIntegrationEnabled() ? buildExternalReference(property.id) : null,
    });
    const accepted = approval.sends.filter((s) => s.accepted).map((s) => s.brand);
    const agency = accepted.length
      ? await publicationAgency(property.id, context.userId, accepted)
      : null;
    if (accepted.length && imobiIntegrationEnabled()) await kickWorker(supabaseAdmin as never);
    return {
      agency,
      registrationAd: { version, propertyRevision, approval },
      partial: approval.sends.some((s) => !s.accepted) || !!approval.pendingWithdrawals?.length,
      enqueued: imobiIntegrationEnabled() ? accepted : [],
      durable: true,
    };
  }
  if (!imobiIntegrationEnabled()) {
    // Imobi OFF: a decisão vai só para o canal próprio de cada marca, sem fila externa.
    const { requestOwnedPublication } = await import("@/lib/imoveis/owned-publication.server");
    const publish = action === "publish" || action === "update";
    const owned = await requestOwnedPublication(supabaseAdmin, {
      propertyId: property.id,
      userId: context.userId,
      brands: providers,
      publish,
      // Versão que o usuário viu na tela; nunca a recém-lida aqui.
      expectedRevision: data.expectedRevision ?? null,
    });
    const failed = owned.filter((r) => !r.ok);
    const describe = (r: (typeof owned)[number]) =>
      `${r.brand}: ${r.conflict ? "cadastro alterado por outra pessoa, recarregue a página" : (r.error ?? "erro")}`;
    if (failed.length === owned.length) {
      throw new Error(failed.map(describe).join("; "));
    }
    const partial = failed.length > 0;
    const agency =
      action === "publish" && owned.some((r) => r.ok)
        ? await publicationAgency(property.id, context.userId, providers)
        : null;
    return {
      enqueued: [] as string[],
      owned,
      durable: true,
      agency,
      partial,
      failedBrands: failed.map((r) => r.brand),
      partialMessage: partial ? failed.map(describe).join("; ") : null,
    };
  }
  const { buildExternalReference } = await import("@/lib/imobibrasil/serializers");
  // Uma única transação fixa a decisão de disponibilidade, a revisão e as
  // intenções por destino. O request HTTP abaixo só acelera o worker.
  const { data: requested, error: requestError } = await supabaseAdmin.rpc(
    "property_publication_request" as never,
    {
      _property_id: property.id,
      _providers: providers,
      _action: action,
      _requested_by: context.userId,
      _external_reference: buildExternalReference(property.id),
      _expected_revision: null,
    } as never,
  );
  if (requestError) throw new Error(requestError.message);
  if (!(requested as { ok?: boolean } | null)?.ok) {
    throw new Error("Não foi possível persistir a decisão de publicação.");
  }
  // Imóvel do Gestão publicado sem agenciamento: cria uma única vez, sem
  // nunca sobrescrever. Falha aqui não bloqueia a publicação (fica pendente).
  const agency =
    action === "publish" ? await publicationAgency(property.id, context.userId, providers) : null;
  await kickWorker(supabaseAdmin as never);
  return { enqueued: providers, durable: true, agency };
}

export const enqueuePropertySync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: EnqueueSyncInput) => data)
  .handler(async ({ data, context }) => enqueuePropertySyncCore(context, data));

export const getPropertySyncStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { propertyId: string }) => data)
  .handler(async ({ data, context }): Promise<PublicationStatusView[]> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [publicationResult, jobResult, propertyResult, rateResult] = await Promise.all([
      context.supabase
        .from("property_provider_publications")
        .select("*")
        .eq("property_id", data.propertyId),
      context.supabase
        .from("property_sync_jobs")
        .select("id, provider, action, status, attempts, last_error_category, next_run_at")
        .eq("property_id", data.propertyId)
        .in("status", ["pending", "processing", "retry"]),
      context.supabase
        .from("properties")
        .select("revision, gallery_revision, updated_at")
        .eq("id", data.propertyId)
        .maybeSingle(),
      supabaseAdmin.rpc("provider_rate_status" as never),
    ]);
    for (const result of [publicationResult, jobResult, propertyResult, rateResult]) {
      if (result.error) throw new Error(result.error.message);
    }
    const publications = publicationResult.data;
    const jobs = jobResult.data;
    const prop = propertyResult.data;
    const rateIndex = new Map(
      ((rateResult.data ?? []) as unknown as Array<{ provider: ImobiProvider; rate_limited_until: string | null }>)
        .map((row) => [row.provider, row.rate_limited_until]),
    );
    const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);

    const jobIndex = new Map(
      (jobs ?? []).map((job) => [
        job.provider,
        {
          id: job.id,
          action: job.action,
          status: job.status,
          attempts: job.attempts,
          errorCategory: job.last_error_category ?? null,
          nextRunAt: job.next_run_at ?? null,
        },
      ]),
    );
    return (publications ?? []).map((row) => ({
      provider: row.provider as ImobiProvider,
      enabled: row.enabled,
      status: row.status,
      externalPropertyId: row.external_property_id,
      externalReference: row.external_reference,
      externalPublicUrl: row.external_public_url,
      lastSyncedAt: row.last_synced_at,
      lastVerifiedAt: row.last_verified_at,
      lastErrorMessage: row.last_error_message,
      lastErrorCategory: row.last_error_category ?? null,
      rateLimitedUntil: rateIndex.get(row.provider as ImobiProvider) ?? null,
      activeJob: jobIndex.get(row.provider) ?? null,
      media: {
        status: row.media_status ?? null,
        desiredRevision: (prop as { gallery_revision?: number } | null)?.gallery_revision ?? null,
        confirmedRevision: row.synced_gallery_revision ?? null,
        orderGuarantee: row.media_order_guarantee ?? null,
        expectedCount: row.media_expected_count ?? null,
        syncedCount: row.media_synced_count ?? null,
        failedCount: row.media_failed_count ?? null,
        remoteCount: row.media_remote_count ?? null,
        lastSyncedAt: row.last_media_synced_at ?? null,
        lastVerifiedAt: row.last_media_verified_at ?? null,
        noProgressRuns: Number(row.media_no_progress_runs ?? 0),
        attentionReason: row.media_attention_reason ?? null,
      },
      cadastro: {
        localRevision: (prop as { revision?: number } | null)?.revision ?? null,
        savedAt: (prop as { updated_at?: string } | null)?.updated_at ?? null,
        confirmedRevision: row.confirmed_revision ?? null,
        divergent: list((row.last_field_verification as { divergent?: unknown } | null)?.divergent),
        unverifiable: list((row.last_field_verification as { unverifiable?: unknown } | null)?.unverifiable),
        conflictCount: row.conflict_count ?? 0,
      },
      characteristics: {
        syncedAt: row.characteristic_synced_at ?? null,
        incomplete: row.characteristic_sync_incomplete === true,
        count: Array.isArray(row.characteristic_codes) ? row.characteristic_codes.length : 0,
      },
      remote: {
        createState: row.create_state ?? null,
        createAbsentChecks: Number(row.create_absent_checks ?? 0),
        createAmbiguousAt: row.create_ambiguous_at ?? null,
        createFirstRequestedAt:
          (row as { create_first_requested_at?: string | null }).create_first_requested_at ?? null,
        matchCount: row.remote_match_count ?? null,
        matchIds: Array.isArray(row.remote_match_ids)
          ? (row.remote_match_ids as string[]).map(String)
          : [],
        checkedAt: row.remote_match_checked_at ?? null,
      },
    }));
  });

/** Painel de saúde: `/account/status` dos provedores + fila. Somente administradores. */
export const getProvidersHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (isAdmin !== true) throw new Error("Acesso restrito a administradores.");

    const { fetchAccountStatus } = await import("@/lib/imobibrasil/catalogs.server");
    const accountChecks = await Promise.allSettled(
      IMOBI_PROVIDER_KEYS.map((provider) => fetchAccountStatus(provider)),
    );
    const accounts = accountChecks.map((check, index) => check.status === "fulfilled"
      ? check.value
      : { provider: IMOBI_PROVIDER_KEYS[index], ok: false, configured: null,
          message: "Não foi possível consultar a conta neste momento." });

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [pendingRows, failedRows, recentRows] = await Promise.all([
      supabaseAdmin
        .from("property_sync_jobs")
        .select("id", { count: "exact", head: true })
        .in("status", ["pending", "processing", "retry"]),
      supabaseAdmin
        .from("property_sync_jobs")
        .select("id", { count: "exact", head: true })
        .eq("status", "failed"),
      supabaseAdmin
        .from("property_sync_jobs")
        .select(
          "id, property_id, provider, action, status, attempts, last_error_message, updated_at",
        )
        .order("updated_at", { ascending: false })
        .limit(10),
    ]);
    const queueError = pendingRows.error ?? failedRows.error ?? recentRows.error;
    if (queueError) throw new Error(queueError.message);

    return {
      accounts,
      queue: { pending: pendingRows.count ?? 0, failed: failedRows.count ?? 0 },
      recent: recentRows.data ?? [],
    };
  });

/** Atualiza o cache de catálogos do provedor. Read-only na API externa. */
export const refreshProviderCatalogs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { provider: string }) => data)
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (isAdmin !== true) throw new Error("Acesso restrito a administradores.");
    if (!isImobiProvider(data.provider)) throw new Error("Provedor inválido.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { refreshProviderCatalogs: refresh } = await import("@/lib/imobibrasil/catalogs.server");
    return refresh(supabaseAdmin, data.provider);
  });

/** Catálogos em cache para alimentar os selects do formulário. */
export const listProviderCatalog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (data: { provider: string; kind: "city" | "property_type" | "characteristic" }) => data,
  )
  .handler(async ({ data, context }) => {
    if (!isImobiProvider(data.provider)) throw new Error("Provedor inválido.");
    const { data: rows, error } = await context.supabase
      .from("provider_catalog_items")
      .select("external_code, label, group_name")
      .eq("provider", data.provider)
      .eq("kind", data.kind)
      .order("label", { ascending: true });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/**
 * Ferramenta administrativa SOMENTE LEITURA: lista as referências que o site
 * responde com mais de um anúncio, além das criações que ficaram sem resposta
 * confirmada. Não publica, não altera e não exclui nada — serve para decidir
 * manualmente, no painel do site, qual anúncio permanece.
 */
export const listRemoteDuplicateReferences = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Apenas administradores podem conferir duplicidades.");

    const { data, error } = await context.supabase
      .from("property_provider_publications")
      .select(
        "property_id, provider, external_reference, external_property_id, create_state, remote_match_count, remote_match_ids, remote_match_checked_at, properties(titulo)",
      )
      .or("remote_match_count.gt.1,create_state.not.is.null")
      .order("remote_match_checked_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);

    return (data ?? []).map((row) => ({
      propertyId: row.property_id as string,
      titulo:
        (row as { properties?: { titulo?: string | null } | null }).properties?.titulo ?? null,
      provider: row.provider as ImobiProvider,
      reference: row.external_reference as string,
      canonicalId: row.external_property_id as string | null,
      createState: (row.create_state ?? null) as string | null,
      matchCount: (row.remote_match_count ?? null) as number | null,
      matchIds: Array.isArray(row.remote_match_ids)
        ? (row.remote_match_ids as string[]).map(String)
        : [],
      checkedAt: (row.remote_match_checked_at ?? null) as string | null,
    }));
  });

export type OwnedPhotoProgress = {
  brand: "cordial" | "morar";
  total: number;
  ready: number;
  retained: number;
  working: number;
  failed: Array<{ imageId: string; position: number; message: string | null; uncertain: boolean; canRetry: boolean }>;
};

export type OwnedPublicationView = {
  brand: "cordial" | "morar";
  state: "published" | "withdrawn" | "draft" | "none";
  publicReference: string | null;
  url: string | null;
  decision: "publish" | "withdraw" | null;
  updatedAt: string | null;
  /** Revisão do imóvel lida junto com este estado (enviada de volta ao publicar). */
  propertyRevision: number | null;
  photoProgress?: OwnedPhotoProgress;
};

/** Estado real nos sites próprios (Cordial e Morar), lido do canal de cada marca. */
export const getOwnedPublicationStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { propertyId: string }) => data)
  .handler(async ({ data, context }): Promise<OwnedPublicationView[]> => {
    // RLS do usuário: só lê o estado de imóveis que ele já pode ver.
    const { data: visible, error } = await context.supabase
      .from("properties").select("id, revision").eq("id", data.propertyId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!visible) throw new Error("Imóvel não encontrado ou sem permissão.");
    const propertyRevision = ((visible as { revision?: number | null }).revision ?? null) as number | null;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { sitePublicHost } = await import("@/lib/cordial-site/domains");
    const [c, m, photos] = await Promise.all([
      supabaseAdmin.from("cordial_site_publications")
        .select("state, public_id, public_reference, own_decision, updated_at").eq("property_id", data.propertyId).maybeSingle(),
      supabaseAdmin.from("morar_site_publications")
        .select("state, public_id, public_reference, manual_withdrawn, updated_at").eq("property_id", data.propertyId).maybeSingle(),
      supabaseAdmin.rpc("owned_photo_progress" as never, { _property: data.propertyId } as never),
    ]);
    if (c.error) throw new Error(c.error.message);
    if (m.error) throw new Error(m.error.message);
    if (photos.error && !["PGRST202", "42883"].includes(photos.error.code)) throw new Error(photos.error.message);
    const progress = (photos.data ?? []) as OwnedPhotoProgress[];
    const view = (brand: "cordial" | "morar", row: Record<string, unknown> | null, decision: OwnedPublicationView["decision"]): OwnedPublicationView => {
      const state = (row?.state as OwnedPublicationView["state"]) ?? "none";
      return {
        brand, state, decision,
        publicReference: (row?.public_reference as string) ?? null,
        url: state === "published" && row?.public_id ? `https://${sitePublicHost(brand)}/imovel/${row.public_id}` : null,
        updatedAt: (row?.updated_at as string) ?? null,
        propertyRevision,
        photoProgress: progress.find((row) => row.brand === brand),
      };
    };
    const cr = c.data as Record<string, unknown> | null;
    const mr = m.data as Record<string, unknown> | null;
    return [
      view("cordial", cr, (cr?.own_decision as OwnedPublicationView["decision"]) ?? null),
      view("morar", mr, mr ? (mr.manual_withdrawn ? "withdraw" : "publish") : null),
    ];
  });

/** The user's property scope and existing per-brand publication permission apply to retries. */
export const retryOwnedPublicationPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ propertyId: z.string().uuid(), imageId: z.string().uuid(), brand: z.enum(["cordial", "morar"]) }))
  .handler(async ({ data, context }) => {
    const visible = await context.supabase.from("properties").select("id").eq("id", data.propertyId).maybeSingle();
    if (visible.error || !visible.data) throw new Error("Imóvel não encontrado ou sem permissão.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const allowed = await supabaseAdmin.rpc(`${data.brand}_site_can_publish`, { _actor: context.userId });
    if (allowed.error || allowed.data !== true) throw new Error("Sem permissão para publicar neste site.");
    const retry = await supabaseAdmin.rpc("owned_photo_retry" as never, {
      _property: data.propertyId, _brand: data.brand, _image: data.imageId,
    } as never);
    if (retry.error) throw new Error("Não foi possível repetir o tratamento desta foto.");
    return { queued: retry.data === true };
  });
