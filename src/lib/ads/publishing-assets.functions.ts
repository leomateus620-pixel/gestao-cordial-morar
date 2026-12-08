import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireMarketingAction, type AdsContext } from "./authorization.server";
import { AdProviderError } from "./types";

const scope = z.object({ connectionId: z.uuid(), imobiliaria: z.enum(["cordial", "morar"]) });
async function credential(context: AdsContext, data: z.output<typeof scope>) {
  await requireMarketingAction(context, "create_draft", data.imobiliaria);
  await requireMarketingAction(context, "read_ad_budget", data.imobiliaria);
  const { resolveConnectionCredential, resolvePageCredential } =
    await import("./credentials.server");
  const current = await resolveConnectionCredential(data.connectionId, {
    platform: "meta",
    imobiliaria: data.imobiliaria,
  });
  if (!current.connection.page_id || !current.connection.external_account_id)
    throw new AdProviderError("not_connected", "Conta e Página Meta não vinculadas.");
  return {
    token: current.token,
    pageId: current.connection.page_id,
    pageCredential: () => resolvePageCredential(data.connectionId),
  };
}

export const findMetaDraftRegions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scope.extend({ query: z.string().trim().min(2).max(80) }).parse)
  .handler(async ({ data, context }) => {
    const conn = await credential(context, data);
    const { searchBrazilMetaRegions } = await import("./publishing-assets.server");
    return searchBrazilMetaRegions(data.query, conn.token);
  });

export const metaDraftPublications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    scope.extend({
      source: z.enum(["instagram", "facebook"]),
      after: z
        .string()
        .regex(/^[\w=+/-]{1,1200}$/)
        .optional(),
      page: z.number().int().min(1).max(8).default(1),
      link: z.string().trim().max(800).optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const conn = await credential(context, data);
    const p = await conn.pageCredential();
    if (p.connection.page_id !== conn.pageId || p.connection.imobiliaria !== data.imobiliaria)
      throw new AdProviderError("no_permission", "Página fora da conexão selecionada.");
    const {
      readMetaTargetAssets,
      listMetaPublications,
      findMetaPublication,
      publicationLinkKey,
      META_PUBLICATION_PAGE_LIMIT,
    } = await import("./publishing-assets.server");
    const instagram =
      data.source === "instagram"
        ? (await readMetaTargetAssets(conn.pageId, p.token)).instagram
        : undefined;
    if (!data.link) {
      const result = await listMetaPublications(
        p.token,
        conn.pageId,
        data.source,
        instagram?.id,
        data.after,
      );
      return { ...result, next: data.page < META_PUBLICATION_PAGE_LIMIT ? result.next : null };
    }
    const key = publicationLinkKey(data.link, data.source);
    if (!key)
      throw new AdProviderError(
        "invalid_parameter",
        "Informe um link de publicação da plataforma selecionada.",
      );
    const row = await findMetaPublication(
      p.token,
      conn.pageId,
      data.source,
      (candidate) => publicationLinkKey(candidate.permalink ?? "", data.source) === key,
      instagram?.id,
    );
    return { entries: row ? [row] : [], next: null };
  });
