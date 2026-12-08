import { createHash } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireMarketingAction, type AdsContext } from "./authorization.server";
import { AdProviderError } from "./types";

const entityId = z.string().regex(/^\d{1,80}$/);
type MetaAd = {
  id: string;
  name: string;
  account_id: string;
  campaign_id: string;
  adset_id: string;
  status?: string;
  effective_status?: string;
  updated_time?: string;
  creative?: {
    id?: string;
    name?: string;
    title?: string;
    body?: string;
    thumbnail_url?: string;
    image_url?: string;
  };
};
const adFields =
  "id,name,account_id,campaign_id,adset_id,status,effective_status,updated_time,creative{id,name,title,body,thumbnail_url,image_url}";
const inventorySchema = z.object({ campaignId: z.uuid() });

async function campaignScope(context: AdsContext, campaignId: string, write = false) {
  const access = await requireMarketingAction(context, write ? "set_delivery" : "read_metrics");
  // The App Review role remains on the sanitized, anonymous reporting surface.
  if (access.isReviewer) throw new AdProviderError("no_permission", "Inventário indisponível.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as SupabaseClient;
  const { data: campaign, error } = await db
    .from("marketing_campaigns")
    .select("id,imobiliaria,external_campaign_id,external_account_id,connection_id")
    .eq("id", campaignId)
    .eq("platform", "meta")
    .maybeSingle();
  if (
    error ||
    !campaign?.connection_id ||
    !campaign.external_campaign_id ||
    !campaign.external_account_id
  )
    throw new AdProviderError("not_connected", "Campanha Meta sem vínculo.");
  await requireMarketingAction(
    context,
    write ? "set_delivery" : "read_metrics",
    campaign.imobiliaria,
  );
  const { resolveConnectionCredential } = await import("./credentials.server");
  const { normalizeAccountId } = await import("./meta.graph.server");
  const account = normalizeAccountId(campaign.external_account_id);
  const externalCampaign = entityId.parse(campaign.external_campaign_id);
  const credential = await resolveConnectionCredential(campaign.connection_id, {
    platform: "meta",
    imobiliaria: campaign.imobiliaria,
    accountId: account,
  });
  return { db, campaign, account, externalCampaign, ...credential };
}

function thumbnail(value?: string) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      ["fbcdn.net", "cdninstagram.com"].some(
        (base) => host === base || host.endsWith("." + base),
      ) &&
      !["access_token", "appsecret_proof", "client_secret"].some((key) => url.searchParams.has(key))
    )
      return url.href;
  } catch {
    /* invalid provider URL */
  }
  return null;
}

function revision(ad: MetaAd) {
  return createHash("sha256")
    .update(JSON.stringify([ad.id, ad.status, ad.updated_time, ad.creative?.id, ad.name]))
    .digest("hex");
}

export const getMetaCampaignInventory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(inventorySchema.parse)
  .handler(async ({ context, data }) => {
    const scope = await campaignScope(context, data.campaignId);
    const { metaPages, normalizeAccountId } = await import("./meta.graph.server");
    const [adsets, ads, intents] = await Promise.all([
      metaPages<{
        id: string;
        account_id: string;
        campaign_id: string;
        name: string;
        effective_status?: string;
        status?: string;
      }>(`/${scope.externalCampaign}/adsets`, scope.token, {
        fields: "id,account_id,campaign_id,name,status,effective_status",
      }),
      metaPages<MetaAd>(`/${scope.externalCampaign}/ads`, scope.token, { fields: adFields }),
      scope.db
        .from("meta_ad_pause_intents")
        .select("external_ad_id")
        .eq("connection_id", scope.campaign.connection_id)
        .eq("campaign_id", scope.campaign.id)
        .in("state", ["sending", "uncertain"]),
    ]);
    if (intents.error)
      throw new AdProviderError("partial_data", "Operações de entrega indisponíveis.");
    const pending = new Set((intents.data ?? []).map((item) => item.external_ad_id));
    const adsetIds = new Set(adsets.map((row) => entityId.parse(row.id)));
    if (
      adsetIds.size !== adsets.length ||
      new Set(ads.map((row) => row.id)).size !== ads.length ||
      [...adsets, ...ads].some(
        (row) =>
          normalizeAccountId(row.account_id) !== scope.account ||
          row.campaign_id !== scope.externalCampaign,
      ) ||
      ads.some((row) => !adsetIds.has(row.adset_id))
    )
      throw new AdProviderError("partial_data", "A hierarquia da Meta veio incompleta.");
    return {
      agency: String(scope.campaign.imobiliaria),
      account: scope.account,
      checkedAt: new Date().toISOString(),
      hasWriteScope: scope.connection.capabilities?.scopes?.includes("ads_management") === true,
      adsets: adsets.map((row) => ({
        id: row.id,
        name: row.name,
        status: row.status,
        delivery: row.effective_status,
      })),
      ads: ads.map((row) => ({
        id: entityId.parse(row.id),
        adsetId: row.adset_id,
        name: row.name,
        status: row.status,
        delivery: row.effective_status,
        creativeName: row.creative?.name,
        creativeTitle: row.creative?.title?.slice(0, 200),
        creativeBody: row.creative?.body?.slice(0, 2000),
        thumbnail: thumbnail(row.creative?.thumbnail_url),
        image: thumbnail(row.creative?.image_url),
        pausePending: pending.has(row.id),
        revision: revision(row),
      })),
    };
  });

const pauseSchema = inventorySchema.extend({
  adId: entityId,
  adsetId: entityId,
  revision: z.string().regex(/^[a-f0-9]{64}$/),
  reconcile: z.boolean().default(false),
});

export const pauseMetaCampaignAd = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: z.input<typeof pauseSchema>) => pauseSchema.parse(data))
  .handler(async ({ context, data }) => {
    const scope = await campaignScope(context, data.campaignId, true);
    if (!scope.connection.capabilities?.scopes?.includes("ads_management"))
      throw new AdProviderError(
        "no_permission",
        "A credencial precisa de ads_management confirmado.",
      );
    const { metaGraph, metaGraphCommand, normalizeAccountId } = await import("./meta.graph.server");
    const read = async () => {
      const ad = await metaGraph<MetaAd>(`/${data.adId}`, scope.token, { fields: adFields });
      if (
        ad.id !== data.adId ||
        ad.campaign_id !== scope.externalCampaign ||
        ad.adset_id !== data.adsetId ||
        normalizeAccountId(ad.account_id) !== scope.account
      )
        throw new AdProviderError("no_permission", "Anúncio fora do conjunto selecionado.");
      return ad;
    };
    const current = await read();
    const { data: previous, error: readError } = await scope.db
      .from("meta_ad_pause_intents")
      .select("id")
      .eq("connection_id", scope.campaign.connection_id)
      .eq("external_ad_id", data.adId)
      .in("state", ["sending", "uncertain"])
      .maybeSingle();
    if (readError) throw new AdProviderError("conflict", "Não foi possível consultar a operação.");
    const record = async (id: string, state: "done" | "failed" | "uncertain") => {
      const { error } = await scope.db
        .from("meta_ad_pause_intents")
        .update({ state, checked_at: new Date().toISOString() })
        .eq("id", id)
        .in("state", ["sending", "uncertain"]);
      if (error)
        throw new AdProviderError("outcome_uncertain", "Confira novamente o status da Meta.");
    };
    if (current.status === "PAUSED") {
      if (previous) await record(previous.id, "done");
      return { state: "paused" as const };
    }
    if (previous) return { state: "uncertain" as const };
    if (data.reconcile || revision(current) !== data.revision || current.status !== "ACTIVE")
      return { state: "changed" as const };

    const { data: intent, error } = await scope.db
      .from("meta_ad_pause_intents")
      .insert({
        campaign_id: data.campaignId,
        connection_id: scope.campaign.connection_id,
        external_ad_id: data.adId,
        external_adset_id: data.adsetId,
        actor_id: context.userId,
        revision: data.revision,
        state: "sending",
      })
      .select("id")
      .single();
    if (error?.code === "23505") return { state: "uncertain" as const };
    if (error || !intent)
      throw new AdProviderError("conflict", "Não foi possível registrar a pausa.");

    let accepted = false;
    try {
      const response = await metaGraphCommand<{ success?: boolean }>(`/${data.adId}`, scope.token, {
        status: "PAUSED",
      });
      accepted = response.success === true;
      if (!accepted || (await read()).status !== "PAUSED")
        throw new AdProviderError("outcome_uncertain", "Pausa pendente de confirmação.");
      await record(intent.id, "done");
      return { state: "paused" as const };
    } catch (error) {
      const definitive =
        !accepted &&
        error instanceof AdProviderError &&
        ["no_permission", "invalid_parameter", "token_expired"].includes(error.code);
      await record(intent.id, definitive ? "failed" : "uncertain");
      return { state: definitive ? ("failed" as const) : ("uncertain" as const) };
    }
  });
