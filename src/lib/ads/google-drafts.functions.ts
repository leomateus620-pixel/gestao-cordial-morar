import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  canReadMarketingSpend,
  requireMarketingAction,
  type AdsContext,
} from "./authorization.server";
import {
  googleDraftSchema,
  googleImageFits,
  googleDraftProblems,
  type GoogleDraftMedia,
  type GoogleDraftScope,
  type GoogleStoredDraft,
} from "./google-drafts.model";
import { AdProviderError } from "./types";

const agency = z.enum(["cordial", "morar"]);
const scopeSchema = z.object({
  connectionId: z.uuid(),
  agency,
  accountId: z.string().regex(/^\d{10}$/),
});
const imageRole = z.enum(["landscape", "square", "logo"]);
const imageRef = /^upload:([0-9a-f-]{36}\.(?:jpg|png))$/i;
const bucket = "google-ad-drafts";
const columns = "id,revision,connection_id,account_id,imobiliaria,payload,updated_at";
const commandEvidence = "id,state,local_campaign_id,external_campaign_id,evidence";

async function admin() {
  return (await import("@/integrations/supabase/client.server"))
    .supabaseAdmin as unknown as SupabaseClient;
}
async function scoped(context: AdsContext, scope: GoogleDraftScope) {
  await requireMarketingAction(context, "google_manage_campaigns", scope.agency);
  const db = await admin();
  const { data, error } = await db
    .from("ad_platform_connections")
    .select("id,external_account_id,account_label,status")
    .eq("id", scope.connectionId)
    .eq("platform", "google")
    .eq("imobiliaria", scope.agency)
    .eq("external_account_id", scope.accountId)
    .maybeSingle();
  if (error || !data)
    throw new AdProviderError("not_connected", "Conta Google fora do vínculo selecionado.");
  return { db, account: data };
}
async function credential(scope: GoogleDraftScope) {
  const { resolveConnectionCredential } = await import("./credentials.server");
  return resolveConnectionCredential(scope.connectionId, {
    platform: "google",
    imobiliaria: scope.agency,
    accountId: scope.accountId,
  });
}
const scopeOf = (draft: Omit<GoogleStoredDraft, "command">): GoogleDraftScope => ({
  connectionId: draft.connection_id,
  agency: draft.imobiliaria,
  accountId: draft.account_id,
});
function pathFor(scope: GoogleDraftScope, draftId: string, ref: string) {
  const filename = imageRef.exec(ref)?.[1];
  if (!filename) throw new AdProviderError("invalid_parameter", "Referência de mídia inválida.");
  return `${scope.agency}/${scope.connectionId}/${draftId}/${filename}`;
}
async function draftFor(context: AdsContext, id: string) {
  await requireMarketingAction(context, "google_manage_campaigns");
  const db = await admin();
  const { data, error } = await db
    .from("google_ad_drafts")
    .select(columns)
    .eq("id", id)
    .maybeSingle();
  if (error || !data) throw new AdProviderError("no_permission", "Rascunho indisponível.");
  const draft = data as Omit<GoogleStoredDraft, "command">;
  const scope = scopeOf(draft);
  const { account } = await scoped(context, scope);
  return { db, draft, scope, account };
}

export const listGoogleCreationAccounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ agency: agency.optional() }).parse)
  .handler(async ({ context, data }) => {
    await requireMarketingAction(context, "google_manage_campaigns");
    const brands = await Promise.all(
      (data.agency ? [data.agency] : (["cordial", "morar"] as const)).map(async (brand) => {
        const { data, error } = await context.supabase.rpc("marketing_can_act", {
          p_action: "google_manage_campaigns",
          p_agency: brand,
        });
        return data === true && !error ? brand : null;
      }),
    );
    const active = brands.filter((brand) => brand !== null);
    if (!active.length) return [];
    const { data: connections, error } = await context.supabase.rpc("ad_connections_public");
    if (error) throw new Error("Não foi possível consultar as contas Google.");
    return (connections ?? [])
      .filter(
        (item) =>
          item.platform === "google" &&
          (item.imobiliaria === "cordial" || item.imobiliaria === "morar") &&
          active.includes(item.imobiliaria) &&
          /^\d{10}$/.test(item.external_account_id ?? ""),
      )
      .map((item) => ({
        connectionId: String(item.id),
        agency: agency.parse(item.imobiliaria),
        accountId: String(item.external_account_id),
        label: String(item.account_label || item.external_account_id),
        connected: item.status === "connected",
      }));
  });

export const listGoogleDrafts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scopeSchema.parse)
  .handler(async ({ context, data }): Promise<GoogleStoredDraft[]> => {
    const { db } = await scoped(context, data);
    const { data: drafts, error } = await db
      .from("google_ad_drafts")
      .select(columns)
      .eq("connection_id", data.connectionId)
      .eq("imobiliaria", data.agency)
      .eq("account_id", data.accountId)
      .order("updated_at", { ascending: false })
      .limit(30);
    if (error) throw new Error("Não foi possível carregar os rascunhos Google.");
    if (!drafts?.length) return [];
    const commands = await db
      .from("google_ad_commands")
      .select("draft_id,id,state,local_campaign_id,external_campaign_id")
      .in(
        "draft_id",
        drafts.map((draft) => draft.id),
      )
      .neq("state", "rejected");
    if (commands.error) throw new Error("Não foi possível consultar os envios Google.");
    const byDraft = new Map((commands.data || []).map((command) => [command.draft_id, command]));
    return drafts.map((draft) => ({
      ...draft,
      command: byDraft.get(draft.id) ?? null,
    })) as GoogleStoredDraft[];
  });

export const saveGoogleDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    scopeSchema.extend({
      id: z.uuid().optional(),
      revision: z.number().int().min(1).optional(),
      draft: googleDraftSchema,
    }).parse,
  )
  .handler(async ({ context, data }): Promise<GoogleStoredDraft> => {
    const { db } = await scoped(context, data);
    const { data: saved, error } = await db.rpc("google_ad_save_draft", {
      p_actor: context.userId,
      p_connection: data.connectionId,
      p_agency: data.agency,
      p_account: data.accountId,
      p_id: data.id ?? null,
      p_revision: data.revision ?? null,
      p_payload: data.draft,
    });
    if (error || !saved)
      throw new AdProviderError("conflict", "O rascunho mudou. Atualize a lista antes de salvar.");
    return { ...saved, command: null };
  });

export const googleCampaignRegions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scopeSchema.extend({ query: z.string().trim().min(2).max(80) }).parse)
  .handler(async ({ context, data }) => {
    await scoped(context, data);
    const { token } = await credential(data);
    return (await import("./google-creation.server")).googleRegions(data.query, token);
  });

export const googleDraftImages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scopeSchema.parse)
  .handler(async ({ context, data }) => {
    await scoped(context, data);
    const { token } = await credential(data);
    return (await import("./google-creation.server")).googleImages(data.accountId, token);
  });

export const googleDraftImageUrls = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ draftId: z.uuid(), refs: z.array(z.string().regex(imageRef)).max(48) }).parse,
  )
  .handler(async ({ context, data }) => {
    const { db, scope } = await draftFor(context, data.draftId);
    const paths = [...new Set(data.refs)].map((ref) => pathFor(scope, data.draftId, ref));
    if (!paths.length) return [];
    const { data: signed, error } = await db.storage.from(bucket).createSignedUrls(paths, 900);
    if (error) throw new Error("Não foi possível abrir a prévia das imagens.");
    return (signed ?? []).flatMap((entry) =>
      entry.signedUrl && entry.path
        ? [{ ref: "upload:" + entry.path.split("/").at(-1), url: entry.signedUrl }]
        : [],
    );
  });

export const uploadGoogleDraftImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: FormData) => z.instanceof(FormData).parse(value))
  .handler(async ({ context, data }) => {
    const draftId = z.uuid().parse(data.get("draftId"));
    const role = imageRole.parse(data.get("role"));
    const file = data.get("file");
    if (!(file instanceof File) || file.size > 5 * 1024 * 1024)
      throw new AdProviderError("invalid_parameter", "Escolha JPEG ou PNG de até 5 MB.");
    const { db, draft, scope } = await draftFor(context, draftId);
    const { data: locked, error: check } = await db
      .from("google_ad_commands")
      .select("id")
      .eq("draft_id", draftId)
      .neq("state", "rejected")
      .maybeSingle();
    if (check || locked)
      throw new AdProviderError("conflict", "Este rascunho já possui um envio registrado.");
    const { inspectAdImage } = await import("./drafts.media");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const size = inspectAdImage(bytes);
    if (!googleImageFits(role, size.width, size.height))
      throw new AdProviderError(
        "invalid_parameter",
        "A proporção ou as dimensões não servem para este campo.",
      );
    const ref = `upload:${crypto.randomUUID()}.${size.mime === "image/png" ? "png" : "jpg"}`;
    const path = pathFor(scope, draftId, ref);
    const saved = await db.storage
      .from(bucket)
      .upload(path, bytes, { contentType: size.mime, upsert: false });
    if (saved.error) throw new Error("Não foi possível salvar a imagem.");
    const signed = await db.storage.from(bucket).createSignedUrl(path, 900);
    return {
      draftId: draft.id,
      asset: { ref, label: file.name.slice(0, 120), role },
      url: signed.data?.signedUrl ?? null,
    };
  });

function incomingImages(draft: GoogleStoredDraft["payload"]) {
  const images: GoogleDraftMedia[] =
    draft.format === "search"
      ? []
      : draft.groups.flatMap((group) => group.creatives.flatMap((creative) => creative.media));
  if (draft.format === "performance_max" && draft.logo) images.push(draft.logo);
  return images;
}

async function prepared(state: Awaited<ReturnType<typeof draftFor>>, commandId: string) {
  const { scope, draft, db } = state;
  const payload = googleDraftSchema.parse(draft.payload);
  const problems = googleDraftProblems(payload);
  if (problems.length) throw new AdProviderError("invalid_parameter", problems[0].message);
  const { token } = await credential(scope);
  const server = await import("./google-creation.server");
  const { getGoogleAccount } = await import("./providers/google.server");
  const account = await getGoogleAccount(scope.accountId, token);
  if (account.manager || account.testAccount || account.currency !== "BRL")
    throw new AdProviderError(
      "no_permission",
      "Selecione uma conta de anúncios em produção com moeda BRL.",
    );
  const today = new Intl.DateTimeFormat("sv-SE", {
    dateStyle: "short",
    timeZone: account.timezone,
  }).format(new Date());
  if (payload.startDate < today)
    throw new AdProviderError("invalid_parameter", "A data inicial deve ser hoje ou posterior.");
  await server.validateGoogleRegions(
    scope.accountId,
    token,
    payload.regions.map((region) => region.id),
  );
  if (payload.format === "performance_max")
    await server.requireGoogleLeadGoal(scope.accountId, token);
  const refs = incomingImages(payload);
  const sourceIds = [
    ...new Set(
      refs.filter((image) => image.ref.startsWith("asset:")).map((image) => image.ref.slice(6)),
    ),
  ];
  const catalog = new Map(
    (await server.googleImages(scope.accountId, token, sourceIds)).map((item) => [item.id, item]),
  );
  const resolved = new Map<
    string,
    { resource?: string; data?: string; width: number; height: number }
  >();
  const { inspectAdImage } = await import("./drafts.media");
  let bytesLoaded = 0;
  for (const image of refs) {
    let value = resolved.get(image.ref);
    if (!value && image.ref.startsWith("asset:")) {
      const id = image.ref.slice(6);
      const item = catalog.get(id);
      if (item) value = { ...item, resource: `customers/${scope.accountId}/assets/${id}` };
    } else if (!value) {
      const file = await db.storage.from(bucket).download(pathFor(scope, draft.id, image.ref));
      if (file.data && !file.error) {
        bytesLoaded += file.data.size;
        if (bytesLoaded > 8 * 1024 * 1024)
          throw new AdProviderError(
            "invalid_parameter",
            "Use imagens com até 8 MB no total por envio, ou selecione recursos da conta.",
          );
        const bytes = new Uint8Array(await file.data.arrayBuffer());
        value = { ...inspectAdImage(bytes), data: Buffer.from(bytes).toString("base64") };
      }
    }
    if (!value || !googleImageFits(image.role, value.width, value.height))
      throw new AdProviderError("invalid_parameter", `Confira as dimensões de ${image.label}.`);
    resolved.set(image.ref, value);
  }
  const { buildGoogleCreation } = await import("./google-creation.model");
  return {
    token,
    operations: buildGoogleCreation(payload, scope.accountId, commandId, resolved),
    assets: [...resolved.values()].flatMap((item) => (item.resource ? [item.resource] : [])),
    server,
  };
}

async function latestCommand(db: SupabaseClient, draftId: string) {
  const { data, error } = await db
    .from("google_ad_commands")
    .select(commandEvidence)
    .eq("draft_id", draftId)
    .neq("state", "rejected")
    .maybeSingle();
  if (error) throw new AdProviderError("conflict", "Não foi possível consultar o envio anterior.");
  return data;
}

const revisionInput = z.object({ id: z.uuid(), revision: z.number().int().min(1) });

export const validateGoogleDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(revisionInput.parse)
  .handler(async ({ context, data }) => {
    const state = await draftFor(context, data.id);
    if (data.revision !== state.draft.revision)
      throw new AdProviderError("conflict", "Revise a versão mais recente.");
    const commandId = crypto.randomUUID();
    const request = await prepared(state, commandId);
    await request.server.googleMutation(
      state.scope.accountId,
      request.token,
      request.operations,
      true,
    );
    return { revision: data.revision };
  });

type CommandResult = {
  state: "linked" | "uncertain" | "confirmed" | "rejected";
  campaignId?: string;
};
async function confirmAndLink(
  context: AdsContext,
  state: Awaited<ReturnType<typeof draftFor>>,
  command: NonNullable<Awaited<ReturnType<typeof latestCommand>>>,
): Promise<CommandResult> {
  const { db, scope, draft } = state;
  if (command.state === "linked")
    return { state: "linked", campaignId: command.local_campaign_id ?? undefined };
  const { token } = await credential(scope);
  const { googleProvider, searchGoogleRows } = await import("./providers/google.server");
  const { googleExternalName } = await import("./google-creation.model");
  let externalId: string | undefined = command.external_campaign_id ?? undefined;
  if (!externalId) {
    if (command.state === "sending") return { state: "uncertain" };
    const rows = await searchGoogleRows<{ campaign: { id: string; name: string } }>(
      scope.accountId,
      `SELECT campaign.id, campaign.name FROM campaign WHERE campaign.name LIKE '%GC-${command.id}%' AND campaign.status != 'REMOVED'`,
      token,
    );
    const expected = googleExternalName(draft.payload.name, command.id);
    const matching = rows.filter((r) => r.campaign?.name === expected);
    if (matching.length !== 1) return { state: "uncertain" };
    externalId = matching[0].campaign.id;
  }
  if (!/^\d{1,20}$/.test(externalId)) return { state: "uncertain" };
  const campaign = await googleProvider.getCampaign(scope.accountId, externalId, token);
  const format =
    draft.payload.format === "performance_max"
      ? "PERFORMANCE_MAX"
      : draft.payload.format === "search"
        ? "SEARCH"
        : "DISPLAY";
  if (
    campaign.name !== googleExternalName(draft.payload.name, command.id) ||
    campaign.nativeStatus !== "PAUSED" ||
    campaign.channelType !== format
  )
    return { state: "uncertain" };
  const { confirmsGoogleStructure, getGoogleInventory } = await import("./google-inventory.server");
  const resources = Array.isArray(command.evidence?.assets)
    ? (command.evidence.assets as string[])
    : [];
  const inventory = await getGoogleInventory(scope.accountId, token, externalId, format);
  if (!confirmsGoogleStructure(draft.payload, inventory, new Set(resources)))
    return { state: "confirmed" };
  const id = externalId;
  const { error: confirmError } = await db
    .from("google_ad_commands")
    .update({
      state: "confirmed",
      external_campaign_id: id,
      updated_at: new Date().toISOString(),
    })
    .eq("id", command.id)
    .in("state", ["uncertain", "confirmed"]);
  if (confirmError) return { state: "confirmed" };
  const { data: existing, error: check } = await db
    .from("marketing_campaigns")
    .select("id,connection_id,sync_status")
    .eq("platform", "google")
    .eq("imobiliaria", scope.agency)
    .eq("external_account_id", scope.accountId)
    .eq("external_campaign_id", id)
    .maybeSingle();
  if (check || (existing?.connection_id && existing.connection_id !== scope.connectionId))
    return { state: "confirmed" };
  let localId = existing?.id as string | undefined;
  if (!localId || existing?.sync_status === "error") {
    const { importCampaign } = await import("./ads.functions");
    const today = new Date().toISOString().slice(0, 10);
    const since = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    const result = await importCampaign(context, {
      platform: "google",
      connectionId: scope.connectionId,
      imobiliaria: scope.agency,
      accountId: scope.accountId,
      campaignId: id,
      range: { since, until: today },
    });
    if (!result.ok) return { state: "confirmed" };
    localId = result.campaignId;
  }
  const saved = await db
    .from("google_ad_commands")
    .update({
      state: "linked",
      local_campaign_id: localId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", command.id)
    .eq("state", "confirmed");
  return saved.error ? { state: "confirmed" } : { state: "linked", campaignId: localId };
}

export const createPausedGoogleCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(revisionInput.extend({ confirmed: z.literal(true) }).parse)
  .handler(async ({ context, data }): Promise<CommandResult> => {
    const state = await draftFor(context, data.id);
    if (state.draft.revision !== data.revision)
      throw new AdProviderError("conflict", "Revise a versão mais recente.");
    const previous = await latestCommand(state.db, data.id);
    if (previous) return confirmAndLink(context, state, previous);
    const commandId = crypto.randomUUID();
    const request = await prepared(state, commandId);
    await request.server.googleMutation(
      state.scope.accountId,
      request.token,
      request.operations,
      true,
    );
    const claimed = await state.db.rpc("google_ad_begin_creation", {
      p_actor: context.userId,
      p_id: data.id,
      p_revision: data.revision,
      p_command: commandId,
    });
    if (claimed.error)
      throw new AdProviderError("conflict", "O rascunho foi alterado. Revise antes de enviar.");
    if (claimed.data !== commandId) return { state: "uncertain" };
    let responses: string[];
    try {
      responses = await request.server.googleMutation(
        state.scope.accountId,
        request.token,
        request.operations,
        false,
      );
    } catch (error) {
      const rejected =
        error instanceof AdProviderError &&
        ["invalid_parameter", "no_permission", "rate_limited"].includes(error.code);
      const result = await state.db
        .from("google_ad_commands")
        .update({
          state: rejected ? "rejected" : "uncertain",
          updated_at: new Date().toISOString(),
          error_code: error instanceof AdProviderError ? error.code : "outcome_uncertain",
        })
        .eq("id", commandId)
        .eq("state", "sending");
      if (rejected && !result.error) throw error;
      return { state: "uncertain" };
    }
    const base = `customers/${state.scope.accountId}/`;
    const campaigns = responses.filter(
      (name) =>
        name.startsWith(base + "campaigns/") && /^\d{1,20}$/.test(name.slice(base.length + 10)),
    );
    const externalId = campaigns.length === 1 ? campaigns[0].slice(base.length + 10) : null;
    const evidence = {
      assets: [...request.assets, ...responses.filter((name) => name.startsWith(base + "assets/"))],
    };
    const saved = await state.db
      .from("google_ad_commands")
      .update({
        state: externalId ? "confirmed" : "uncertain",
        external_campaign_id: externalId,
        evidence,
        updated_at: new Date().toISOString(),
      })
      .eq("id", commandId)
      .eq("state", "sending")
      .select(commandEvidence)
      .single();
    if (saved.error || !saved.data || !externalId) return { state: "uncertain" };
    try {
      return await confirmAndLink(context, state, saved.data);
    } catch {
      return { state: "confirmed" };
    }
  });

export const reconcileGoogleCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.uuid() }).parse)
  .handler(async ({ context, data }): Promise<CommandResult> => {
    const state = await draftFor(context, data.id);
    const previous = await latestCommand(state.db, data.id);
    if (!previous) throw new AdProviderError("conflict", "Nenhum envio pendente.");
    // After the network deadline a lost response is reconciled with reads only.
    if (previous.state === "sending") {
      const stale = await state.db
        .from("google_ad_commands")
        .update({ state: "uncertain" })
        .eq("id", previous.id)
        .eq("state", "sending")
        .lt("updated_at", new Date(Date.now() - 60_000).toISOString())
        .select(commandEvidence)
        .maybeSingle();
      if (stale.error || !stale.data) return { state: "uncertain" };
      return confirmAndLink(context, state, stale.data);
    }
    return confirmAndLink(context, state, previous);
  });

export const readGoogleCreativeInventory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.uuid(),
      since: z.iso.date(),
      until: z.iso.date(),
      omitSpend: z.boolean().optional(),
    }).parse,
  )
  .handler(async ({ context, data }) => {
    const access = await requireMarketingAction(context, "read_metrics");
    if (
      access.isReviewer ||
      data.since > data.until ||
      Date.parse(data.until) - Date.parse(data.since) > 366 * 86400000
    )
      throw new AdProviderError("no_permission", "Detalhes indisponíveis.");
    const db = await admin();
    const { data: row, error } = await db
      .from("marketing_campaigns")
      .select("connection_id,imobiliaria,external_account_id,external_campaign_id,provider_state")
      .eq("id", data.id)
      .eq("platform", "google")
      .maybeSingle();
    if (error || !row?.connection_id || !row.external_account_id || !row.external_campaign_id)
      throw new AdProviderError("not_connected", "Campanha Google sem vínculo.");
    const scope = {
      connectionId: row.connection_id,
      agency: agency.parse(row.imobiliaria),
      accountId: String(row.external_account_id),
    };
    await requireMarketingAction(context, "read_metrics", scope.agency);
    const { token } = await credential(scope);
    const format = row.provider_state?.channelType;
    if (format !== "SEARCH" && format !== "DISPLAY" && format !== "PERFORMANCE_MAX") return null;
    const financial =
      !data.omitSpend && (await canReadMarketingSpend(context, access, scope.agency));
    const { getGoogleInventory } = await import("./google-inventory.server");
    const inventory = await getGoogleInventory(
      scope.accountId,
      token,
      row.external_campaign_id,
      format,
      data,
      financial,
    );
    const relevant = inventory.groups.flatMap((group) => [
      ...group.assets.map((asset) => asset.resource),
      ...group.ads.flatMap((ad) => [...ad.landscape, ...ad.square]),
    ]);
    const prefix = `customers/${scope.accountId}/assets/`;
    const ids = [
      ...new Set(
        relevant.filter((name) => name.startsWith(prefix)).map((name) => name.slice(prefix.length)),
      ),
    ];
    const { googleImages } = await import("./google-creation.server");
    const images = await googleImages(scope.accountId, token, ids);
    return { ...inventory, financial, images: images.filter((image) => image.url) };
  });
