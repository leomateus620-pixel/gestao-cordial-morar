import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { siteDefaultSettings } from "./channel.server";
import { siteSettingsChangeSummary } from "./panel-changes";
import { publicPropertySchema, settingsSchema, type SiteSettings } from "./contract";

const brandSchema = z.enum(["cordial", "morar"]);
type Channel = z.infer<typeof brandSchema>;
const brandInput = z.object({ brand: brandSchema });

async function requireAdmin(db: SupabaseClient, userId: string) {
  const checked = await db.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (checked.error || checked.data !== true) throw new Error("Acesso restrito à administração.");
}

function parsePublished(brand: Channel, content: unknown) {
  const stored = z.record(z.string(), z.unknown()).safeParse(content ?? {});
  return settingsSchema.safeParse(
    stored.success ? { ...siteDefaultSettings(brand), ...stored.data } : content,
  );
}

async function publishedSettings(db: SupabaseClient, brand: Channel) {
  const { data, error } = await db
    .from(`${brand}_site_settings`)
    .select("content,updated_at")
    .eq("id", true)
    .single();
  if (error || !data) throw new Error("Não foi possível ler a configuração publicada.");
  const parsed = parsePublished(brand, data.content);
  if (!parsed.success) throw new Error("A configuração publicada contém campos inválidos.");
  return { settings: parsed.data, revision: data.updated_at as string };
}

export const getSitePanel = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(brandInput)
  .handler(async ({ data, context }) => {
    const db = context.supabase as unknown as SupabaseClient;
    await requireAdmin(db, context.userId);
    return publishedSettings(db, data.brand);
  });

export const getSitePanelHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(brandInput)
  .handler(async ({ data, context }) => {
    const db = context.supabase as unknown as SupabaseClient;
    await requireAdmin(db, context.userId);
    const { brand } = data;
    const history = await db
      .from(`${brand}_site_audit`)
      .select("id,actor,created_at,before_value,after_value")
      .eq("entity", `${brand}_site_settings`)
      .order("id", { ascending: false })
      .limit(25);
    if (history.error) throw new Error("Não foi possível ler o histórico do site.");
    const entries = history.data ?? [];
    const ids = [...new Set(entries.flatMap(({ actor }) => (actor ? [String(actor)] : [])))];
    const people = ids.length ? await db.from("profiles").select("id,nome").in("id", ids) : null;
    const names = new Map((people?.data ?? []).map(({ id, nome }) => [id, nome]));
    return entries.map((entry) => {
      const before = parsePublished(brand, entry.before_value?.content);
      const after = parsePublished(brand, entry.after_value?.content);
      return {
        id: String(entry.id),
        when: String(entry.created_at),
        author: entry.actor ? (names.get(entry.actor) ?? `Usuário ${entry.actor}`) : "Sistema",
        changes:
          before.success && after.success ? siteSettingsChangeSummary(before.data, after.data) : [],
      };
    });
  });

export const findSitePanelProperties = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    brandInput.extend({
      q: z.string().trim().max(100).default(""),
      ids: z.array(z.string().uuid()).max(20).default([]),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = context.supabase as unknown as SupabaseClient;
    const result = await db.rpc("site_panel_find_properties", {
      _brand: data.brand,
      _query: data.q,
      _ids: data.ids,
    });
    if (result.error) throw new Error("Não foi possível consultar imóveis publicados.");
    return z.array(publicPropertySchema).parse(result.data ?? []);
  });

const changedSettings = (base: SiteSettings, proposed: SiteSettings) =>
  Object.fromEntries(
    Object.entries(proposed).filter(
      ([key, value]) => JSON.stringify(base[key as keyof SiteSettings]) !== JSON.stringify(value),
    ),
  );

export const publishSitePanel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    brandInput.extend({
      revision: z.string().datetime({ offset: true }),
      settings: settingsSchema,
    }),
  )
  .handler(async ({ data, context }) => {
    const db = context.supabase as unknown as SupabaseClient;
    await requireAdmin(db, context.userId);
    const current = await publishedSettings(db, data.brand);
    if (current.revision !== data.revision) return { conflict: true as const };
    const saved = await db.rpc("site_panel_publish", {
      _brand: data.brand,
      _expected: data.revision,
      _changes: changedSettings(current.settings, data.settings),
    });
    if (saved.error) {
      if (saved.error.code === "22023") throw new Error(saved.error.message);
      throw new Error("Não foi possível publicar a configuração.");
    }
    if (saved.data?.conflict !== false) return { conflict: true as const };
    return { conflict: false as const, snapshot: await publishedSettings(db, data.brand) };
  });
