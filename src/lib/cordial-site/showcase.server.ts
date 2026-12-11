/**
 * Vitrine semanal (somente servidor). Isolada do Realce: não lê nem grava testes do Realce,
 * não altera fotos/galerias dos imóveis e grava apenas no bucket privado `cordial-showcase`.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_SCHEDULE,
  SHOWCASE_MODEL,
  SHOWCASE_PROMPT,
  SHOWCASE_PROMPT_VERSION,
  SHOWCASE_REPEAT_WEEKS,
  SHOWCASE_SIZE,
  addWeeks,
  canRegenerate,
  chooseBest,
  chooseCandidate,
  isLandscape,
  liveWeek,
  planWorker,
  type Candidate,
  type ShowcaseSchedule,
  type ShowcaseState,
  type WeekRow,
} from "./showcase";
import { showcaseAdapter } from "@/lib/site-showcase/brand-adapter";
import type { SiteBrand } from "./brand";
import {
  OWNED_PHOTO_BUCKET,
  publicationAsset,
  readStoredPhoto,
} from "@/lib/imoveis/owned-photo-storage.server";
import { decodeRaster } from "@/lib/imoveis/watermark-purejs.server";
import { detectImageType } from "@/lib/imoveis/watermark.server";

const GATEWAY = "https://ai.gateway.lovable.dev";
// Tabelas novas ainda não usadas em tipos gerados por todo o projeto: cliente sem tipos estritos.
type Db = SupabaseClient;

export type EditOutcome =
  | { kind: "ok"; bytes: Uint8Array }
  | { kind: "fail"; message: string; pause?: boolean }
  | { kind: "retry"; message: string }
  | { kind: "uncertain"; message: string };

function b64ToBytes(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function safeMessage(text: string, fallback: string) {
  try {
    const j = JSON.parse(text);
    const m = j?.error?.message ?? j?.message;
    if (typeof m === "string" && m) return m.slice(0, 240);
  } catch { /* não-JSON */ }
  return fallback;
}

export async function editPhoto(bytes: Uint8Array, mime: string): Promise<EditOutcome> {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) return { kind: "fail", message: "IA não configurada.", pause: true };
  const form = new FormData();
  form.set("model", SHOWCASE_MODEL);
  form.set("prompt", SHOWCASE_PROMPT);
  form.set("size", SHOWCASE_SIZE.size);
  form.set("quality", "high");
  form.set("output_format", "jpeg");
  form.set("stream", "true");
  form.set("image", new File([bytes as BlobPart], "foto.jpg", { type: mime }));
  let res: Response;
  try {
    res = await fetch(`${GATEWAY}/v1/images/edits`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "X-Lovable-AIG-SDK": "fetch" },
      body: form,
    });
  } catch {
    return { kind: "uncertain", message: "A conexão com a IA caiu durante o envio." };
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (res.status === 429 || res.status >= 500) return { kind: "retry", message: "Serviço de IA ocupado no momento." };
    if (res.status === 402) return { kind: "fail", message: safeMessage(text, "Créditos de IA insuficientes."), pause: true };
    if (res.status === 403) return { kind: "fail", message: safeMessage(text, "Acesso à IA bloqueado."), pause: true };
    return { kind: "fail", message: safeMessage(text, "A IA recusou esta foto.") };
  }
  if (!res.body) return { kind: "uncertain", message: "Resposta vazia da IA." };
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let final: string | null = null;
  let errorMsg: string | null = null;
  let events = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buffer.indexOf("\n\n")) >= 0) {
        const frame = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        const data = frame.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
        if (!data || data === "[DONE]") continue;
        try {
          const ev = JSON.parse(data);
          events++;
          if (ev.type === "error" || ev.error) errorMsg = String(ev.error?.message ?? ev.message ?? "Erro da IA").slice(0, 240);
          else if (typeof ev.type === "string" && ev.type.endsWith(".completed") && ev.b64_json) final = ev.b64_json;
        } catch { /* quadro incompleto */ }
      }
    }
  } catch {
    return { kind: "uncertain", message: "A resposta da IA foi interrompida." };
  }
  if (final) return { kind: "ok", bytes: b64ToBytes(final) };
  if (errorMsg) return { kind: "fail", message: errorMsg };
  return { kind: "uncertain", message: events ? "A IA não entregou a imagem final." : "A IA encerrou sem resposta." };
}

async function sha(bytes: Uint8Array) {
  const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

const showcaseMaxBytes = 10 * 1024 * 1024;

/** Published legacy and treated photos live in different private buckets. */
export function showcasePhotoLocation(brand: SiteBrand, storagePath: string | null, size: "card" | "full") {
  if (!storagePath) return null;
  if (storagePath.startsWith("owned-photos/")) {
    return publicationAsset(brand, storagePath)
      ? { bucket: OWNED_PHOTO_BUCKET, path: `${storagePath}/${size}.jpg` }
      : null;
  }
  return { bucket: "property-images", path: storagePath };
}

export function bannerDimensions(bytes: Uint8Array) {
  if (bytes.length > showcaseMaxBytes || detectImageType(bytes) !== "image/jpeg") return null;
  try {
    const { width, height } = decodeRaster(bytes, "image/jpeg", 2);
    // The vendor can round dimensions. The site still needs a horizontal banner.
    return width >= 960 && height >= 500 && isLandscape({ width, height }) ? { width, height } : null;
  } catch {
    return null;
  }
}

export async function readSchedule(db: Db, brand: SiteBrand = "cordial"): Promise<ShowcaseSchedule & { paused: boolean }> {
  const A = showcaseAdapter(brand);
  const { data } = await db.from(A.settings).select("*").eq("id", true).maybeSingle();
  return {
    paused: data?.paused ?? false,
    prepareDow: data?.prepare_dow ?? DEFAULT_SCHEDULE.prepareDow,
    prepareHour: data?.prepare_hour ?? DEFAULT_SCHEDULE.prepareHour,
    activateHour: data?.activate_hour ?? DEFAULT_SCHEDULE.activateHour,
  };
}

/** Imóveis publicados no site da marca com a capa autorizada (primeira foto). */
export async function loadCandidates(db: Db, brand: SiteBrand = "cordial"): Promise<Candidate[]> {
  const A = showcaseAdapter(brand);
  const [{ data: eligible, error: e1 }, { data: media, error: e2 }] = await Promise.all([
    db.from(A.eligible).select("property_id,public_id,published_at").limit(3000),
    db.from(A.media).select("id,public_id,position,version,width,height").order("position").limit(20000),
  ]);
  if (e1 || e2) throw new Error("Não foi possível ler os imóveis publicados.");
  const cover = new Map<string, { id: string; version: string; width: number | null; height: number | null }>();
  for (const m of media ?? []) if (!cover.has(m.public_id)) cover.set(m.public_id, m);
  return (eligible ?? []).flatMap((e) => {
    const c = cover.get(e.public_id);
    return c ? [{ propertyId: e.property_id, publicId: e.public_id, mediaId: c.id, mediaVersion: c.version, width: c.width, height: c.height, publishedAt: e.published_at }] : [];
  });
}

export type Scored = Candidate & { score: number; reason: string };

/** Nota estética (0–10) das capas, por IA de visão, em uma única chamada. Falha → null (usa a regra por data). */
export async function scoreCandidates(db: Db, cands: Candidate[], brand: SiteBrand = "cordial"): Promise<Scored[] | null> {
  const A = showcaseAdapter(brand);
  const key = process.env["LOVABLE_API_KEY"];
  if (!key || !cands.length) return null;
  const list = cands.slice(0, 24);
  const { data: paths } = await db.from(A.media).select("id,version,storage_path").in("id", list.map((c) => c.mediaId));
  const urls = await Promise.all(
    list.map(async (c) => {
      const p = paths?.find((x) => x.id === c.mediaId && x.version === c.mediaVersion)?.storage_path;
      const source = p ? showcasePhotoLocation(brand, p, "card") : null;
      return source ? (await db.storage.from(source.bucket).createSignedUrl(source.path, 600)).data?.signedUrl ?? null : null;
    }),
  );
  const content: unknown[] = [{
    type: "input_text",
    text:
      "Você escolhe a foto de abertura do site de uma imobiliária. Avalie cada foto numerada (0..n-1) de 0 a 10 considerando: visual moderno, acabamento e fachada bonitos; riqueza de detalhes e composição; luz e céu agradáveis. " +
      "Penalize fortemente terreno de obra, terra exposta, entulho, muros de tijolo inacabados, ruas de chão, fotos escuras, tortas ou desfocadas. Marque reject=true quando houver problema grave para uma abertura premium. Responda em JSON com o motivo curto em português.",
  }];
  list.forEach((_, i) => {
    if (urls[i]) content.push({ type: "input_text", text: `Foto ${i}:` }, { type: "input_image", image_url: urls[i], detail: "low" });
  });
  let res: Response;
  try {
    res = await fetch(`${GATEWAY}/v1/responses`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Lovable-API-Key": key, Authorization: `Bearer ${key}`, "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra",
        stream: true,
        store: false,
        reasoning: { effort: "low" },
        input: [{ role: "user", content }],
        text: {
          format: {
            type: "json_schema",
            name: "notas",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              required: ["items"],
              properties: {
                items: {
                  type: "array",
                  items: {
                    type: "object",
                    additionalProperties: false,
                    required: ["index", "score", "reject", "reason"],
                    properties: { index: { type: "integer" }, score: { type: "number" }, reject: { type: "boolean" }, reason: { type: "string" } },
                  },
                },
              },
            },
          },
        },
      }),
    });
  } catch {
    return null;
  }
  if (!res.ok || !res.body) return null;
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "", text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i: number;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const frame = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const data = frame.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
        if (!data || data === "[DONE]") continue;
        try {
          const ev = JSON.parse(data);
          if (ev.type === "response.output_text.delta" && typeof ev.delta === "string") text += ev.delta;
        } catch { /* parcial */ }
      }
    }
    const parsed = JSON.parse(text) as { items: Array<{ index: number; score: number; reject: boolean; reason: string }> };
    return parsed.items.flatMap((it) => {
      const c = list[it.index];
      return c && !it.reject ? [{ ...c, score: Math.max(0, Math.min(10, it.score)), reason: it.reason.slice(0, 200) }] : [];
    });
  } catch {
    return null;
  }
}

async function recentPropertyIds(db: Db, week: string, brand: SiteBrand) {
  const A = showcaseAdapter(brand);
  const { data } = await db
    .from(A.weeks)
    .select("property_id")
    .gte("week_start", addWeeks(week, -SHOWCASE_REPEAT_WEEKS))
    .in("state", ["ativo", "encerrado", "pronto", "aguardando_revisao"]);
  return (data ?? []).map((r) => r.property_id as string);
}

export async function createWeek(db: Db, week: string, opts: { activate?: boolean; pick?: Candidate; userId?: string } = {}, brand: SiteBrand = "cordial") {
  const A = showcaseAdapter(brand);
  let pick: (Candidate & { score?: number; reason?: string }) | null = opts.pick ?? null;
  if (!pick) {
    const recent = await recentPropertyIds(db, week, brand);
    const pool = (await loadCandidates(db, brand)).filter(isLandscape).filter((c) => !recent.includes(c.propertyId)).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    const scored = await scoreCandidates(db, pool, brand);
    pick = scored ? chooseBest(scored, recent) : chooseCandidate(pool, recent);
  }
  if (!pick) return null;
  const { data, error } = await db
    .from(A.weeks)
    .insert({
      week_start: week,
      property_id: pick.propertyId,
      public_id: pick.publicId,
      media_id: pick.mediaId,
      media_version: pick.mediaVersion,
      source: opts.pick ? "manual" : "auto",
      state: "agendado",
      use_original: true,
      created_by: opts.userId ?? null,
      score: pick.score ?? null,
      score_reason: pick.reason ?? null,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return null; // já existe para a semana: nada a duplicar
    throw new Error("Não foi possível registrar o imóvel da semana.");
  }
  if (opts.activate) await activate(db, data.id, true, brand);
  return data.id as string;
}

export async function activate(db: Db, weekId: string, withOriginal: boolean, brand: SiteBrand = "cordial") {
  const A = showcaseAdapter(brand);
  // Atomic in the database: validates candidate and swaps the active week in one transaction.
  const { data, error } = await db.rpc(A.rpc.activate, { _week: weekId, _original: withOriginal });
  if (error) throw new Error("Não foi possível ativar a semana.");
  return data === true;
}

export type GenerateResult = { ok: boolean; message: string; paused?: boolean };

/** Gera a edição de uma semana. Trava pelo lease: um segundo pedido simultâneo é recusado. */
export async function generate(db: Db, weekId: string, requestedBy?: string, brand: SiteBrand = "cordial"): Promise<GenerateResult> {
  const A = showcaseAdapter(brand);
  const { data: row } = await db.from(A.weeks).select("*").eq("id", weekId).maybeSingle();
  if (!row) return { ok: false, message: "Semana não encontrada." };
  const state = row.state as ShowcaseState;
  if (state !== "agendado" && !canRegenerate(state)) return { ok: false, message: "Já existe uma edição em andamento." };
  if (row.lease_until && new Date(row.lease_until) > new Date()) return { ok: false, message: "Já existe uma edição em andamento." };
  const lease = crypto.randomUUID();
  const attemptNo = (row.attempts ?? 0) + 1;
  const isLive = state === "ativo";
  let claim = db
    .from(A.weeks)
    .update({
      state: isLive ? "ativo" : "gerando",
      lease,
      lease_until: new Date(Date.now() + 5 * 60_000).toISOString(),
      attempts: attemptNo,
      error: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", weekId)
    .eq("attempts", row.attempts ?? 0);
  claim = claim.eq("state", state);
  const { data: claimed } = await claim.select("id");
  if (!claimed?.length) return { ok: false, message: "Já existe uma edição em andamento." };
  const { error: attErr } = await db.from(A.attempts).insert({ week_id: weekId, attempt_no: attemptNo, requested_by: requestedBy ?? null });
  if (attErr) return { ok: false, message: "Pedido duplicado bloqueado." };

  const finish = async (patch: Record<string, unknown>, outcome: string, message: string | null) => {
    const { data, error } = await db.from(A.weeks)
      .update({ ...patch, lease: null, lease_until: null, updated_at: new Date().toISOString() })
      .eq("id", weekId).eq("lease", lease).select("id");
    if (error || !data?.length) return false;
    await db.from(A.attempts).update({ outcome, message, finished_at: new Date().toISOString() })
      .eq("week_id", weekId).eq("attempt_no", attemptNo);
    return true;
  };
  const failState = isLive ? {} : { state: "falhou" };
  const authorizedMedia = () => db.from(A.media).select("storage_path")
    .eq("id", row.media_id).eq("version", row.media_version).eq("public_id",row.public_id).maybeSingle();
  const { data: media } = await authorizedMedia();
  if (!media?.storage_path) {
    await finish({ ...failState, error: "A foto escolhida não está mais publicada." }, "falhou", "foto indisponível");
    return { ok: false, message: "A foto escolhida não está mais publicada." };
  }
  const source = showcasePhotoLocation(brand, media.storage_path, "full");
  const src = source ? await readStoredPhoto(db, source.bucket, source.path, 25 * 1024 * 1024).catch(() => null) : null;
  const mime = src ? detectImageType(src) : null;
  if (!src || !mime) {
    await finish({ ...failState, error: "Não foi possível ler a foto original." }, "falhou", "original ilegível");
    return { ok: false, message: "Não foi possível ler a foto original." };
  }
  const out = await editPhoto(src, mime);
  if (out.kind === "ok") {
    const dimensions = bannerDimensions(out.bytes);
    if (!dimensions) {
      const message = "O resultado recebido não é um banner JPEG válido.";
      await finish({ ...failState, error: message }, "falhou", message);
      return { ok: false, message };
    }
    const checksum = await sha(out.bytes);
    const path = `${weekId}/${checksum}.jpg`;
    const { error: upErr } = await db.storage.from(A.bucket).upload(path, new Blob([out.bytes as BlobPart], { type: "image/jpeg" }), { upsert: true, contentType: "image/jpeg" });
    if (upErr) {
      await finish({ ...failState, error: "A edição ficou pronta, mas não foi salva." }, "falhou", "upload");
      return { ok: false, message: "A edição ficou pronta, mas não foi salva." };
    }
    if (!(await authorizedMedia()).data) {
      const message = "O imóvel ou a foto deixou de estar disponível.";
      await finish({ ...failState, error: message }, "falhou", message);
      return { ok: false, message };
    }
    const saved = await finish(
      {
        state: isLive ? "ativo" : "pronto",
        use_original: false,
        // Timestamp used by the public contract; an automatic release has no reviewer.
        approved_at: new Date().toISOString(),
        approved_by: null,
        storage_path: path,
        checksum,
        ...dimensions,
        model: SHOWCASE_MODEL,
        prompt_version: SHOWCASE_PROMPT_VERSION,
      },
      "ok",
      null,
    );
    return saved
      ? { ok: true, message: isLive ? "Edição disponibilizada na abertura." : "Edição pronta para a troca semanal." }
      : { ok: false, message: "Não foi possível confirmar a edição no cadastro da semana." };
  }
  if (out.kind === "uncertain") {
    await finish(isLive ? { error: out.message } : { state: "incerto", error: out.message }, "incerto", out.message);
    return { ok: false, message: out.message };
  }
  if (out.kind === "fail" && out.pause) {
    await db.from(A.settings).update({ paused: true, last_run_summary: `Pausada: ${out.message}` }).eq("id", true);
  }
  await finish({ ...failState, error: out.message }, out.kind === "fail" && out.pause ? "pausado" : "falhou", out.message);
  return { ok: false, message: out.message, paused: out.kind === "fail" && out.pause };
}

/** Release saved editions from the former workflow, once, while their source is authorized. */
async function releasePreparedBanner(db: Db, brand: SiteBrand, id: string) {
  const A = showcaseAdapter(brand);
  const { data: row } = await db.from(A.weeks)
    .select("id,media_id,media_version,public_id,storage_path,checksum")
    .eq("id", id).eq("state", "aguardando_revisao").maybeSingle();
  if (!row?.storage_path || !row.checksum) return false;
  const { data: source } = await db.from(A.media).select("id").eq("id", row.media_id)
    .eq("version", row.media_version).eq("public_id", row.public_id).maybeSingle();
  if (!source) return false;
  const bytes = await readStoredPhoto(db, A.bucket, row.storage_path, showcaseMaxBytes).catch(() => null);
  if (!bytes || await sha(bytes) !== row.checksum || !bannerDimensions(bytes)) return false;
  const now = new Date().toISOString();
  const { data: updated } = await db.from(A.weeks).update({
    state: "pronto", use_original: false, approved_at: now, approved_by: null, updated_at: now,
  }).eq("id", row.id).eq("state", "aguardando_revisao").eq("checksum", row.checksum).is("lease", null).select("id");
  return !!updated?.length;
}

/** Rotina horária: ativa a semana, prepara a próxima, troca imóvel retirado. Uma geração por execução. */
export async function runShowcase(db: Db, now = new Date(), brand: SiteBrand = "cordial") {
  const A = showcaseAdapter(brand);
  const lock = crypto.randomUUID();
  const { data: got } = await db.rpc(A.rpc.takeLock, { _lease: lock, _seconds: 360 });
  if (got !== true) return { skipped: "em execução" };
  const log: string[] = [];
  try {
    const sched = await readSchedule(db, brand);
    // Lease vencido durante a geração: incerto, sem reenvio automático.
    const { data: stale } = await db
      .from(A.weeks)
      .select("id,state")
      .lt("lease_until", now.toISOString());
    for (const s of stale ?? []) {
      const { data: expired } = await db.from(A.weeks)
        .update(s.state === "gerando" ? { state: "incerto", lease: null, lease_until: null, error: "A geração foi interrompida." } : { lease: null, lease_until: null })
        .eq("id", s.id).lt("lease_until", now.toISOString()).select("id");
      if (!expired?.length) continue;
      await db.from(A.attempts).update({ outcome: "incerto", message: "interrompida", finished_at: now.toISOString() }).eq("week_id", s.id).is("finished_at", null);
      log.push("geração interrompida marcada como incerta");
    }
    // Imóvel ativo saiu do site ou a foto foi revogada: troca para o próximo válido.
    const { data: activeRows } = await db.from(A.weeks).select("id,week_start").eq("state", "ativo");
    if (activeRows?.length) {
      const { data: valid, error } = await db.rpc(A.rpc.active);
      if (!error && !valid?.length) {
        for (const r of activeRows) await db.from(A.weeks).update({ state: "substituido", active_until: now.toISOString(), error: "Imóvel ou foto saiu do site." }).eq("id", r.id);
        log.push("imóvel da semana retirado; substituído");
      }
    }
    const { data: rows } = await db
      .from(A.weeks)
      .select("id,week_start,state,approved_at,use_original")
      .gte("week_start", addWeeks(liveWeek(now, sched), -3))
      .order("created_at");
    const weeks = (rows ?? []) as WeekRow[];
    if (!sched.paused) {
      const live = liveWeek(now, sched);
      const prepared = weeks.find((row) => row.state === "aguardando_revisao" &&
        [live, addWeeks(live, 1)].includes(row.week_start));
      if (prepared && await releasePreparedBanner(db, brand, prepared.id)) {
        Object.assign(prepared, { state: "pronto", approved_at: now.toISOString(), use_original: false });
        log.push("edição preparada liberada");
      }
    }
    const actions = planWorker(now, sched, weeks, sched.paused);
    let generated = false;
    for (const a of actions) {
      if (a.kind === "create-and-activate") {
        const id = await createWeek(db, a.week, { activate: true }, brand);
        log.push(id ? "semana ativada com foto original" : "sem imóvel elegível; abertura neutra");
        if (id && !generated) {
          generated = true;
          const r = await generate(db, id, undefined, brand);
          log.push(r.message);
        }
      } else if (a.kind === "activate") {
        const switched = await activate(db, a.weekId, a.withOriginal, brand);
        if (switched) log.push(a.withOriginal ? "semana ativada com foto original" : "semana ativada com a edição");
      } else if (a.kind === "create") {
        const id = await createWeek(db, a.week, {}, brand);
        log.push(id ? "próxima semana agendada" : "sem imóvel elegível para a próxima semana");
        if (id && !generated) {
          generated = true;
          const r = await generate(db, id, undefined, brand);
          log.push(r.message);
        }
      } else if (a.kind === "generate" && !generated) {
        generated = true;
        const r = await generate(db, a.weekId, undefined, brand);
        log.push(r.message);
      }
    }
    if (sched.paused) log.push("automação pausada");
    const summary = log.join(" · ") || "nada a fazer";
    await db.from(A.settings).update({ last_run_at: now.toISOString(), last_run_summary: summary.slice(0, 500) }).eq("id", true);
    return { ok: true, summary };
  } finally {
    await db.rpc(A.rpc.releaseLock, { _lease: lock });
  }
}

/** Leitura pública da vitrine ativa (já validada pelo banco). */
export async function activeShowcase(db: Db, brand: SiteBrand = "cordial") {
  const A = showcaseAdapter(brand);
  const { data, error } = await db.rpc(A.rpc.active);
  if (error) return null;
  const r = data?.[0];
  if (!r) return null;
  return {
    weekId: r.week_id as string,
    publicId: r.public_id as string,
    edited: r.edited === true && !!r.checksum,
    checksum: (r.checksum as string | null) ?? null,
    storagePath: (r.storage_path as string | null) ?? null,
    focalX: Number(r.focal_x ?? 0.5),
    focalY: Number(r.focal_y ?? 0.5),
  };
}
