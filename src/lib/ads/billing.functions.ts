import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireMarketingAction } from "./authorization.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdConnectionPublic } from "./ads.functions";
import { AdProviderError } from "./types";

export type AdBillingSnapshot = {
  mode: "prepaid" | "postpaid" | "invoice" | "unknown";
  currency: string | null;
  amountDue: string | null;
  accountBudget: string | null;
  checkedAt: string | null;
  state: "available" | "limited" | "unavailable";
};

const empty: AdBillingSnapshot = {
  mode: "unknown",
  currency: null,
  amountDue: null,
  accountBudget: null,
  checkedAt: null,
  state: "unavailable",
};

function cents(value?: string) {
  if (!value || !/^\d{1,18}$/.test(value)) return null;
  const minor = BigInt(value);
  return `${minor / 100n}.${String(minor % 100n).padStart(2, "0")}`;
}

export const readAdBillingSnapshot = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      connectionId: z.uuid(),
      agency: z.enum(["cordial", "morar"]),
      platform: z.enum(["meta", "google"]),
      accountId: z.string().regex(/^\d{1,80}$/),
    }).parse,
  )
  .handler(async ({ data, context }): Promise<AdBillingSnapshot> => {
    await requireMarketingAction(context, "read_ad_billing", data.agency);
    const { resolveConnectionCredential } = await import("./credentials.server");
    try {
      const { token } = await resolveConnectionCredential(data.connectionId, {
        platform: data.platform,
        imobiliaria: data.agency,
        accountId: data.accountId,
      });
      if (data.platform === "google") {
        const { getGoogleAccount, readGoogleBillingLimit } =
          await import("./providers/google.server");
        const account = await getGoogleAccount(data.accountId, token);
        const accountBudget = await readGoogleBillingLimit(
          data.accountId,
          token,
          account.timezone,
        ).catch(() => null);
        return {
          ...empty,
          mode: accountBudget === null ? "unknown" : "invoice",
          accountBudget,
          checkedAt: new Date().toISOString(),
          currency: /^[A-Z]{3}$/.test(account.currency) ? account.currency : null,
          state: accountBudget === null ? "limited" : "available",
        };
      }
      const { getMetaAccount } = await import("./providers/meta.server");
      const { metaGraph, normalizeAccountId } = await import("./meta.graph.server");
      const account = await getMetaAccount(data.accountId, token);
      const currency = /^[A-Z]{3}$/.test(account.currency) ? account.currency : null;
      if (normalizeAccountId(account.account_id) !== data.accountId)
        throw new AdProviderError("no_permission", "Conta de faturamento incompatível.");
      const details = await metaGraph<{
        account_id: string;
        is_prepay_account?: boolean;
        balance?: string;
      }>(`/act_${data.accountId}`, token, { fields: "account_id,is_prepay_account,balance" }).catch(
        () => null,
      );
      if (details && normalizeAccountId(details.account_id) !== data.accountId)
        throw new AdProviderError("no_permission", "Conta de faturamento incompatível.");
      const mode =
        details?.is_prepay_account === true
          ? "prepaid"
          : details?.is_prepay_account === false
            ? "postpaid"
            : "unknown";
      // Graph's balance is the outstanding bill. Only expose units verified for BRL.
      const amountDue = mode === "postpaid" && currency === "BRL" ? cents(details?.balance) : null;
      return {
        ...empty,
        mode,
        currency,
        amountDue,
        checkedAt: new Date().toISOString(),
        state: amountDue === null ? "limited" : "available",
      };
    } catch {
      return empty;
    }
  });

export const listAdBillingConnections = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdConnectionPublic[]> => {
    await requireMarketingAction(context, "read_ad_billing");
    const scopes = await Promise.all(
      (["cordial", "morar"] as const).map(async (agency) => {
        const { data, error } = await context.supabase.rpc("marketing_can_act", {
          p_action: "read_ad_billing",
          p_agency: agency,
        });
        return !error && data === true ? agency : null;
      }),
    );
    const authorized = scopes.filter((agency) => agency !== null);
    if (!authorized.length) return [];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await (supabaseAdmin as unknown as SupabaseClient)
      .from("ad_platform_connections")
      .select("id,imobiliaria,platform,external_account_id,account_label,status,expires_at")
      .in("imobiliaria", authorized)
      .in("platform", ["meta", "google"]);
    if (error) throw new Error("Não foi possível consultar as contas de faturamento.");
    return (data ?? []).map((row) => ({
      id: row.id,
      imobiliaria: row.imobiliaria,
      platform: row.platform,
      accountId: row.external_account_id,
      accountLabel: row.account_label,
      status: row.status,
      configured: true,
      expiresAt: row.expires_at,
      lastError: null,
    }));
  });
