import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { SiteBrand } from "@/lib/cordial-site/brand";
import { addWeeks, liveWeek, prepareAt } from "@/lib/cordial-site/showcase";
import { catalog, gallery, summaries } from "@/lib/cordial-site/service.server";
import {
  analyzePhoto as analyzeFeaturedPhoto,
  decodePublicationRaster,
  renderPhotoVariants,
} from "@/lib/imoveis/photo-treatment.server";
import {
  featuredAdapter,
  featuredPolicySchema,
  FEATURED_SCHEDULE,
  FEATURED_TREATMENT_VERSION,
  rotateFeatured,
  type TonePlan,
} from "./featured";

const failure = (error: unknown, message: string) => {
  if (error) throw new Error(message);
};

export { analyzeFeaturedPhoto };

export async function renderFeaturedVariants(source: Uint8Array, plan: TonePlan) {
  return renderPhotoVariants(await decodePublicationRaster(source), plan);
}

export async function planFeaturedWeek(
  db: SupabaseClient,
  week: string,
  brand: SiteBrand,
  currentIds?: string[],
) {
  const A = featuredAdapter(brand);
  let properties;
  if (currentIds) properties = (await summaries(currentIds, brand)).items;
  else {
    const { data: recentWeeks, error } = await db
      .from(A.weeks)
      .select("id")
      .gte("week_start", addWeeks(week, -4));
    failure(error, "Não foi possível conferir a rotação dos destaques.");
    const recentIds = (recentWeeks ?? []).map((w) => w.id);
    const history = recentIds.length
      ? await db.from(A.items).select("public_id").in("week_id", recentIds)
      : { data: [], error: null };
    failure(history.error, "Não foi possível conferir o histórico dos destaques.");
    const pages = await Promise.all(
      [1, 2, 3, 4].map((pagina) => catalog({ pagina, ordem: "recentes" }, brand)),
    );
    properties = rotateFeatured(
      pages.flatMap((p) => p.items),
      (history.data ?? []).map((i) => i.public_id),
    );
  }
  const items = await Promise.all(
    properties.slice(0, 5).map(async (p, index) => {
      const photos = await gallery(p.id, brand);
      const ordered = p.cover ? [p.cover, ...photos.filter((m) => m.id !== p.cover!.id)] : photos;
      return {
        slot: index + 1,
        publicId: p.id,
        photos: ordered
          .slice(0, 3)
          .map((m, ordinal) => ({ id: m.id, version: m.version, position: m.position, ordinal })),
      };
    }),
  );
  const selected = items.filter((i) => i.photos.length);
  if (!selected.length) return null;
  const { data, error } = await db.rpc(A.plan, { _week: week, _items: selected });
  failure(error, "Não foi possível agendar os cinco destaques.");
  return data as string;
}

/** Optional property scope for a controlled administrator pilot; the hourly worker uses the RPC. */
async function claimSelected(
  db: SupabaseClient,
  weekId: string,
  brand: SiteBrand,
  lease: string,
  publicId: string,
) {
  const A = featuredAdapter(brand);
  const week = await db
    .from(A.weeks)
    .select("id")
    .eq("id", weekId)
    .eq("state", "preparing")
    .maybeSingle();
  if (week.error || !week.data) return { data: [], error: week.error };
  const item = await db
    .from(A.items)
    .select("id")
    .eq("week_id", weekId)
    .eq("public_id", publicId)
    .maybeSingle();
  if (item.error || !item.data) return { data: [], error: item.error };
  const next = await db
    .from(A.photos)
    .select("*")
    .eq("item_id", item.data.id)
    .eq("state", "queued")
    .lt("attempts", 3)
    .order("ordinal")
    .limit(1)
    .maybeSingle();
  if (next.error || !next.data) return { data: [], error: next.error };
  const claim = await db
    .from(A.photos)
    .update({
      state: "processing",
      lease,
      lease_until: new Date(Date.now() + 300_000).toISOString(),
      attempts: next.data.attempts + 1,
      error: null,
    })
    .eq("id", next.data.id)
    .eq("state", "queued")
    .eq("attempts", next.data.attempts)
    .select("*");
  if (claim.data?.length) {
    const event = await db.from(A.events).insert({
      week_id: weekId,
      photo_id: next.data.id,
      kind: "processing",
      detail: { scope: "selected_property" },
    });
    failure(event.error, "Não foi possível registrar a reserva da foto.");
  }
  return claim;
}

export async function processFeaturedPhoto(
  db: SupabaseClient,
  weekId: string,
  brand: SiteBrand,
  publicId?: string,
) {
  const A = featuredAdapter(brand),
    lease = crypto.randomUUID();
  const claim = publicId
    ? await claimSelected(db, weekId, brand, lease, z.string().uuid().parse(publicId))
    : await db.rpc(A.claim, { _week: weekId, _lease: lease });
  failure(claim.error, "Não foi possível reservar a próxima foto.");
  const photo = claim.data?.[0];
  if (!photo) return { processed: false };
  const finish = async (state: string, patch: Record<string, unknown> = {}) => {
    const result = await db
      .from(A.photos)
      .update({ ...patch, state, lease: null, lease_until: null })
      .eq("id", photo.id)
      .eq("lease", lease)
      .select("id");
    failure(result.error, "Não foi possível registrar o tratamento da foto.");
    if (result.data?.length)
      await db.from(A.events).insert({
        week_id: weekId,
        photo_id: photo.id,
        kind: state,
        detail: patch.error ? { message: patch.error } : {},
      });
  };
  try {
    const authorized = () =>
      db
        .from(A.media)
        .select("id")
        .eq("id", photo.media_id)
        .eq("version", photo.media_version)
        .eq("position", photo.source_position)
        .maybeSingle();
    const source = await authorized();
    failure(source.error, "Não foi possível validar a foto publicada.");
    if (!source.data) {
      await finish("invalid", { error: "O imóvel ou a foto saiu do site." });
      return { processed: true, state: "invalid" };
    }
    // The weekly selection is editorial metadata. Each card already has a public gallery.
    await finish("ready", {
      publication_reused: true,
      parameters: null,
      variants: {},
      checksum: null,
      storage_prefix: null,
      treatment_version: FEATURED_TREATMENT_VERSION,
      prepared_at: new Date().toISOString(),
    });
    return { processed: true, state: "ready" };
  } catch (error) {
    const state = "failed";
    const message =
      error instanceof Error ? error.message.slice(0, 240) : "O tratamento não foi concluído.";
    await finish(state, { error: message });
    return { processed: true, state, message };
  }
}

/** Existing authenticated hourly hook; one bounded photo per run, no post-response work. */
export async function runFeatured(
  db: SupabaseClient,
  now = new Date(),
  brand: SiteBrand = "cordial",
) {
  const A = featuredAdapter(brand);
  const { data: settings, error } = await db
    .from(A.settings)
    .select("featured_policy")
    .eq("id", true)
    .maybeSingle();
  if (error) return { skipped: "indisponível" };
  const parsed = featuredPolicySchema.safeParse(settings?.featured_policy);
  if (!parsed.success || !parsed.data.enabled) return { skipped: "desligado" };
  const expired = await db
    .from(A.photos)
    .select("id")
    .eq("state", "processing")
    .lt("lease_until", now.toISOString());
  failure(expired.error, "Não foi possível conferir trabalhos interrompidos.");
  for (const p of expired.data ?? []) {
    await db
      .from(A.photos)
      .update({
        state: "queued",
        lease: null,
        lease_until: null,
        error: "Processamento interrompido.",
      })
      .eq("id", p.id)
      .eq("state", "processing")
      .lt("lease_until", now.toISOString());
  }
  const live = liveWeek(now, FEATURED_SCHEDULE),
    next = addWeeks(live, 1);
  const weeks = [live, ...(now >= prepareAt(next, FEATURED_SCHEDULE) ? [next] : [])];
  let worked = false;
  for (const week of weeks) {
    const result = await db
      .from(A.weeks)
      .select("id,state")
      .eq("week_start", week)
      .neq("state", "superseded")
      .maybeSingle();
    failure(result.error, "Não foi possível ler a semana de destaques.");
    let batch = result.data;
    if (!batch) {
      const id = await planFeaturedWeek(db, week, brand);
      if (!id) continue;
      batch = { id, state: "preparing" };
    }
    if (batch.state === "preparing" && !worked) {
      worked = (await processFeaturedPhoto(db, batch.id, brand)).processed;
    }
    if (week === live && ["preparing", "ready"].includes(batch.state)) {
      const activated = await db.rpc(A.activate, { _week: batch.id });
      failure(activated.error, "Não foi possível ativar a semana preparada.");
    }
  }
  return { ok: true, processed: worked };
}
