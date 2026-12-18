import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { PdfPhotoError, type ImageLoader } from "./pdf";
import { toPdfModel } from "./pdf-model";
import { printPhoto, printProfiles, type PrintProfile } from "./print-photo.server";
import { MAX_FALLBACK_PIXELS, readImageHeader } from "./image-prepare";
import { retryRead } from "../net/retry-read";
import type { InspectionData } from "./types";

const bucket = "inspection-media";
export const PDF_LIMIT = 100 * 1024 * 1024;
const batch = 3;
const READ_GROUP = 6;
const BUFFER_CAP = READ_GROUP * 2;
const REDO_LIMIT = 3;
export const COPY_UNAVAILABLE = "Não foi possível carregar a foto preparada. Tente emitir novamente.";
export const ORIGINAL_MISSING = "Arquivo original da foto não encontrado. Envie a foto novamente.";
export const ORIGINAL_UNREADABLE = "Não foi possível ler ou preparar o arquivo original.";
const SAVE_FAILED = "Não foi possível salvar a preparação das fotos. Tente novamente para continuar.";
/** Falha atribuída ao arquivo de uma foto; qualquer outra falha é do serviço. */
class PhotoSourceError extends Error {}
type Manifest = Record<
  string,
  { source: string | null; sizes: Partial<Record<PrintProfile, number>> }
>;
export type PrintPlanPhoto = {
  id: string;
  path: string;
  number: number;
  room: string;
  source: string;
  profile: PrintProfile;
  size: number;
};

export function planPrintPhotos(
  snapshot: InspectionData,
  manifest: Manifest,
  compact: boolean,
  limit: number,
  draft: boolean,
) {
  const model = toPdfModel(snapshot, { draft, version: snapshot.inspection.current_version + 1 });
  const media = new Map(snapshot.media.map((row) => [row.storage_path, row.id]));
  const target = Math.min(24 * 1024 * 1024, limit * 0.85) / Math.max(1, media.size);
  const photos: PrintPlanPhoto[] = [];
  const missing: PdfPhotoError["failed"] = [];
  let number = 0;
  for (const room of model.rooms)
    for (const photo of room.photos) {
      number++;
      const id = media.get(photo.path)!;
      const info = manifest[id];
      if (!info?.source) {
        missing.push({ number, room: room.name, path: photo.path, reason: ORIGINAL_MISSING });
        continue;
      }
      const detail =
        !!photo.meter ||
        /medidor|hidr[oô]metro|rel[oó]gio de luz|registro (?:de |da |do )?(?:luz|[aá]gua|g[aá]s)/i.test(
          room.name,
        );
      const profile = detail
        ? "detail-1"
        : compact && (info.sizes["regular-1"] ?? Infinity) > target
          ? "compact-1"
          : "regular-1";
      photos.push({
        id,
        path: photo.path,
        number,
        room: room.name,
        source: info.source,
        profile,
        size: info.sizes[profile] ?? 0,
      });
    }
  if (missing.length) throw new PdfPhotoError(missing);
  return photos;
}

async function loadPrintPlan(
  snapshot: InspectionData,
  compact: boolean,
  draft: boolean,
  admin: SupabaseClient<Database>,
) {
  const [manifest, settings] = await Promise.all([
    admin.rpc("inspection_pdf_photo_manifest", { p_inspection: snapshot.inspection.id }),
    admin.storage.getBucket(bucket),
  ]);
  if (manifest.error || settings.error || !settings.data)
    throw new Error("Não foi possível conferir o armazenamento da vistoria. Tente novamente.");
  const limit = Math.min(settings.data.file_size_limit ?? PDF_LIMIT, PDF_LIMIT);
  return {
    photos: planPrintPhotos(snapshot, manifest.data as unknown as Manifest, compact, limit, draft),
    limit,
  };
}

/** Prepara uma foto a partir do original e grava a cópia; devolve os bytes preparados. */
async function prepareOne(
  p: PrintPlanPhoto,
  sb: SupabaseClient<Database>,
  admin: SupabaseClient<Database>,
) {
  let jpeg: Uint8Array;
  try {
    const storage = sb.storage.from(bucket);
    const original = await storage.download(p.path);
    if (!original.data || original.error) {
      const e = original.error as { status?: unknown; statusCode?: unknown; message?: unknown } | null;
      const absent =
        Number(e?.status) === 404 ||
        Number(e?.statusCode) === 404 ||
        /not.?found/i.test(String(e?.message ?? ""));
      throw new PhotoSourceError(absent ? ORIGINAL_MISSING : ORIGINAL_UNREADABLE);
    }
    let bytes = new Uint8Array(await original.data.arrayBuffer());
    const header = readImageHeader(bytes);
    if (header && header.width * header.height > MAX_FALLBACK_PIXELS) {
      const side = printProfiles[p.profile].side;
      const reduced = await storage.download(p.path, {
        transform: {
          width: side,
          height: side,
          resize: "contain",
          format: "origin",
          quality: 90,
        },
      });
      if (!reduced.data || reduced.error) throw new Error("A foto não pôde ser redimensionada.");
      bytes = new Uint8Array(await reduced.data.arrayBuffer());
    }
    jpeg = printPhoto(bytes, p.profile);
  } catch (error) {
    throw error instanceof PhotoSourceError ? error : new PhotoSourceError(ORIGINAL_UNREADABLE);
  }
  const stored = await admin.from("inspection_pdf_photo_copies").upsert(
    {
      media_id: p.id,
      profile: p.profile,
      source_version: p.source,
      jpeg_base64: Buffer.from(jpeg).toString("base64"),
      byte_size: jpeg.length,
      prepared_at: new Date().toISOString(),
    },
    { onConflict: "media_id,profile" },
  );
  if (stored.error) throw new Error(SAVE_FAILED);
  return jpeg;
}

async function preparePrintBatch(
  photos: PrintPlanPhoto[],
  sb: SupabaseClient<Database>,
  admin: SupabaseClient<Database>,
) {
  const pending = photos.filter((p) => !p.size);
  const next = pending.slice(0, batch);
  for (const p of next) {
    try {
      await prepareOne(p, sb, admin);
    } catch (error) {
      if (!(error instanceof PhotoSourceError)) throw error;
      throw new PdfPhotoError([
        { number: p.number, room: p.room, path: p.path, reason: error.message },
      ]);
    }
  }
  return { prepared: photos.length - pending.length + next.length, total: photos.length };
}

type CopyRow = { media_id: string; profile: string; source_version: string; jpeg_base64: string };
type LoaderOptions = { sleep?: (ms: number) => Promise<void> };

/**
 * Entrega a cópia preparada de cada foto pelo próprio caminho, em qualquer ordem e com pedidos
 * simultâneos. Lê o grupo de até 6 fotos que contém a foto pedida (uma leitura por grupo), relê
 * só a foto quando ela não está em memória e refaz a cópia a partir do original se ela sumiu.
 * Nunca transfere o cache ao navegador nem mantém mais que poucos grupos em memória.
 */
export function preparedImageLoader(
  photos: PrintPlanPhoto[],
  sb: SupabaseClient<Database>,
  admin: SupabaseClient<Database>,
  options: LoaderOptions = {},
) {
  const index = new Map(photos.map((p, i) => [p.path, i]));
  const buffer = new Map<string, Uint8Array>();
  const groups = new Map<number, Promise<void>>();
  const state = { incomplete: false, redone: 0, peak: 0 };
  const matches = (p: PrintPlanPhoto, rows: CopyRow[]) =>
    rows.find(
      (c) => c.media_id === p.id && c.profile === p.profile && c.source_version === p.source,
    );
  const decode = (row: CopyRow) => Uint8Array.from(Buffer.from(row.jpeg_base64, "base64"));
  const columns = "media_id,profile,source_version,jpeg_base64";
  async function read(query: () => PromiseLike<{ data: unknown; error: unknown }>) {
    let result: { data: unknown; error: unknown };
    try {
      result = await retryRead(async () => await query(), options);
    } catch {
      throw new Error(COPY_UNAVAILABLE);
    }
    if (result.error) throw new Error(COPY_UNAVAILABLE);
    return (result.data ?? []) as CopyRow[];
  }
  async function loadGroup(group: number) {
    const wanted = photos.slice(group * READ_GROUP, (group + 1) * READ_GROUP);
    const rows = await read(() =>
      admin
        .from("inspection_pdf_photo_copies")
        .select(columns)
        .in(
          "media_id",
          wanted.map((p) => p.id),
        ),
    );
    for (const p of wanted) {
      const row = matches(p, rows);
      if (row) buffer.set(p.path, decode(row));
    }
    // Pedidos fora de ordem não acumulam grupos: o mais antigo sai e é relido sozinho se preciso.
    for (const stale of buffer.keys()) {
      if (buffer.size <= BUFFER_CAP) break;
      buffer.delete(stale);
    }
    state.peak = Math.max(state.peak, buffer.size);
  }
  async function loadOne(p: PrintPlanPhoto) {
    const rows = await read(() =>
      admin
        .from("inspection_pdf_photo_copies")
        .select(columns)
        .in("media_id", [p.id])
        .eq("profile", p.profile)
        .eq("source_version", p.source),
    );
    const row = matches(p, rows);
    return row && decode(row);
  }
  async function redo(p: PrintPlanPhoto) {
    // O limite por montagem protege o tempo da requisição; o restante volta à preparação em lotes.
    if (state.redone >= REDO_LIMIT) {
      state.incomplete = true;
      throw new Error(COPY_UNAVAILABLE);
    }
    state.redone++;
    return prepareOne(p, sb, admin);
  }
  const load: ImageLoader = async (path) => {
    const position = index.get(path);
    const photo = position === undefined ? undefined : photos[position];
    if (position === undefined || !photo) throw new Error(COPY_UNAVAILABLE);
    const group = Math.floor(position / READ_GROUP);
    let pending = groups.get(group);
    if (!pending) {
      pending = loadGroup(group);
      groups.set(group, pending);
    }
    try {
      await pending;
    } catch {
      // Uma leitura de grupo que falhou não condena as fotos: cada uma tenta a leitura própria.
      if (groups.get(group) === pending) groups.delete(group);
    }
    let bytes = buffer.get(path);
    if (bytes) buffer.delete(path);
    else bytes = (await loadOne(photo)) ?? (await redo(photo));
    return { bytes, mime: "image/jpeg" };
  };
  return { load, state };
}

function tooLarge(size: number, limit: number) {
  const mib = (n: number) => (n / 1048576).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return new Error(
    `O PDF ocupa ${mib(size)} MiB. O limite é ${mib(limit)} MiB. A vistoria continua disponível para revisão.`,
  );
}

export async function buildPreparedInspection(
  snapshot: InspectionData,
  sb: SupabaseClient<Database>,
  compact: boolean,
  draft: boolean,
  admin: SupabaseClient<Database> = supabaseAdmin,
) {
  try {
    const { photos, limit } = await loadPrintPlan(snapshot, compact, draft, admin);
    if (photos.some((photo) => !photo.size))
      return { progress: { ...(await preparePrintBatch(photos, sb, admin)), compact } } as const;
    const total = photos.length;
    const imageBytes = photos.reduce((sum, photo) => sum + photo.size, 0);
    if (!compact && imageBytes > Math.min(limit * 0.9, 24 * 1048576))
      return { progress: { prepared: 0, total, compact: true } } as const;
    if (imageBytes > limit) throw tooLarge(imageBytes, limit);
    const { renderOfficialInspection } = await import("./official-pdf.server");
    const loader = preparedImageLoader(photos, sb, admin);
    // Cópias que sumiram além do limite desta montagem voltam à preparação em lotes, sem erro.
    const unfinished = { progress: { prepared: total - 1, total, compact } } as const;
    let document: Awaited<ReturnType<typeof renderOfficialInspection>>;
    try {
      document = await renderOfficialInspection(snapshot, loader.load, draft);
    } catch (error) {
      if (loader.state.incomplete && error instanceof PdfPhotoError) return unfinished;
      throw error;
    }
    if (loader.state.incomplete) return unfinished;
    if (document.bytes.length > limit) {
      if (!compact) return { progress: { prepared: 0, total, compact: true } } as const;
      throw tooLarge(document.bytes.length, limit);
    }
    return { document, total } as const;
  } catch (error) {
    if (!(error instanceof PdfPhotoError)) throw error;
    return {
      photoErrors: error.failed.map(({ number, room, reason }) => ({ number, room, reason })),
    } as const;
  }
}
