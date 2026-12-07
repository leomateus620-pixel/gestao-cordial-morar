import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveConnectionCredential } from "./credentials.server";
import { canonicalCampaignUrl } from "./link-parser";
import { externalId, normalizeAccountId } from "./meta.graph.server";
import { discoverMetaCampaigns } from "./providers/meta.server";
import { AdProviderError } from "./types";

const objectives: Record<string, string> = {
  OUTCOME_LEADS: "Leads qualificados",
  LEAD_GENERATION: "Leads qualificados",
  OUTCOME_TRAFFIC: "Visitas",
  LINK_CLICKS: "Visitas",
  OUTCOME_ENGAGEMENT: "Relacionamento",
  POST_ENGAGEMENT: "Relacionamento",
  OUTCOME_AWARENESS: "Reconhecimento",
  BRAND_AWARENESS: "Reconhecimento",
  REACH: "Reconhecimento",
  OUTCOME_SALES: "Venda",
};

export async function importMorarMetaCampaigns(db: SupabaseClient) {
  const { data: connections, error } = await db
    .from("ad_platform_connections")
    .select("id,external_account_id")
    .eq("platform", "meta")
    .eq("imobiliaria", "morar")
    .eq("credential_mode", "system_user")
    .eq("status", "connected");
  if (error) throw new AdProviderError("provider_error", "Falha ao consultar vínculos da Morar.");

  let imported = 0;
  for (const connection of connections ?? []) {
    if (!connection.external_account_id) continue;
    const accountId = normalizeAccountId(connection.external_account_id);
    const { data: account, error: accountError } = await db
      .from("ad_accounts")
      .select("timezone")
      .eq("connection_id", connection.id)
      .eq("external_account_id", accountId)
      .maybeSingle();
    if (accountError)
      throw new AdProviderError("provider_error", "Falha ao consultar a conta da Morar.");
    // The connection diagnostic registers the account only after a successful Meta read.
    if (!account?.timezone) continue;

    const { token } = await resolveConnectionCredential(connection.id, {
      platform: "meta",
      imobiliaria: "morar",
      accountId,
    });
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: account.timezone }).format();
    const inventory = await discoverMetaCampaigns(accountId, token);
    const rows = inventory.map((campaign) => {
      if (!campaign.accountId || normalizeAccountId(campaign.accountId) !== accountId)
        throw new AdProviderError("no_permission", "A Meta retornou uma campanha de outra conta.");
      const id = externalId(campaign.id);
      return {
        id,
        name: campaign.name,
        objective: objectives[campaign.objective ?? ""] ?? "Leads qualificados",
        status: campaign.status,
        start_date: campaign.startDate ?? null,
        end_date: campaign.endDate ?? null,
        source_url: canonicalCampaignUrl("meta", accountId, id),
      };
    });
    for (let offset = 0; offset < rows.length; offset += 100) {
      const { data, error: importError } = await db.rpc("morar_meta_import_campaigns", {
        p_connection: connection.id,
        p_account: accountId,
        p_today: today,
        p_campaigns: rows.slice(offset, offset + 100),
      });
      if (importError)
        throw new AdProviderError("provider_error", "Falha ao registrar as campanhas da Morar.");
      imported += Number(data);
    }
  }
  return imported;
}

export async function importCordialCampaigns(db: SupabaseClient, platform: "meta" | "google") {
  const { getGoogleAccount, discoverGoogleCampaigns, googleCustomerId } =
    await import("./providers/google.server");
  const { getMetaAccount } = await import("./providers/meta.server");
  const { data: connections, error } = await db
    .from("ad_platform_connections")
    .select("id,external_account_id")
    .eq("platform", platform)
    .eq("imobiliaria", "cordial")
    .eq("credential_mode", platform === "meta" ? "system_user" : "oauth")
    .eq("status", "connected");
  if (error) throw new AdProviderError("provider_error", "Vínculo Cordial indisponível.");
  let imported = 0;
  let found = 0;
  const normalize = platform === "google" ? googleCustomerId : normalizeAccountId;
  for (const connection of connections ?? []) {
    if (!connection.external_account_id) continue;
    const accountId = normalize(connection.external_account_id);
    const { token } = await resolveConnectionCredential(connection.id, {
      platform,
      imobiliaria: "cordial",
      accountId,
    });
    const account =
      platform === "google"
        ? await getGoogleAccount(accountId, token)
        : await getMetaAccount(accountId, token);
    if (normalize(account.account_id) !== accountId)
      throw new AdProviderError("no_permission", "A conta não corresponde ao vínculo Cordial.");
    const timezone = "timezone_name" in account ? account.timezone_name : account.timezone;
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: timezone }).format();
    const inventory =
      platform === "google"
        ? await discoverGoogleCampaigns(accountId, token)
        : await discoverMetaCampaigns(accountId, token);
    const rows = inventory.map((campaign) => {
      if (!campaign.accountId || normalize(campaign.accountId) !== accountId)
        throw new AdProviderError("no_permission", "Campanha de outra conta.");
      const id = externalId(campaign.id);
      return {
        id,
        name: campaign.name,
        objective:
          objectives[campaign.objective ?? ""] ??
          (platform === "google" ? "Visitas" : "Leads qualificados"),
        status: campaign.status,
        start_date: campaign.startDate ?? null,
        end_date: campaign.endDate ?? null,
        source_url: canonicalCampaignUrl(platform, accountId, id),
        provider_state: {
          nativeStatus: campaign.nativeStatus ?? null,
          deliveryStatus: campaign.deliveryStatus ?? null,
          channelType: campaign.channelType ?? null,
          channelSubtype: campaign.channelSubtype ?? null,
        },
      };
    });
    for (let offset = 0; offset < rows.length; offset += 100) {
      const { data, error: importError } = await db.rpc("cordial_ads_import_inventory", {
        p_connection: connection.id,
        p_platform: platform,
        p_account: accountId,
        p_today: today,
        p_campaigns: rows.slice(offset, offset + 100),
      });
      if (importError)
        throw new AdProviderError("provider_error", "Inventário Cordial não registrado.");
      imported += Number(data);
    }
    found += rows.length;
  }
  return { found, imported };
}
