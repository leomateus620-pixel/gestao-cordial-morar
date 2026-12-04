import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { PdfPhotoError, type ImageLoader } from "./pdf";
import { toPdfModel } from "./pdf-model";
import { printPhoto, printProfiles, type PrintProfile } from "./print-photo.server";
import { MAX_FALLBACK_PIXELS, readImageHeader } from "./image-prepare";
import type { InspectionData } from "./types";

const bucket = "inspection-media";
export const PDF_LIMIT = 100 * 1024 * 1024;
const batch = 3;
type Manifest = Record<
  string,
  { source: string | null; sizes: Partial<Record<PrintProfile, number>> }
>;
type Photo = {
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
  const photos: Photo[] = [];
  const missing: PdfPhotoError["failed"] = [];
  let number = 0;
  for (const room of model.rooms)
    for (const photo of room.photos) {
      number++;
      const id = media.get(photo.path)!;
      const info = manifest[id];
      if (!info?.source) {
        missing.push({ number, room: room.name, path: photo.path, reason: "Original ausente." });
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

async function preparePrintBatch(
  photos: Photo[],
  sb: SupabaseClient<Database>,
  admin: SupabaseClient<Database>,
) {
  const pending = photos.filter((p) => !p.size);
  const next = pending.slice(0, batch);
  for (const p of next) {
    let jpeg: Uint8Array;
    try {
      const storage = sb.storage.from(bucket);
      const original = await storage.download(p.path);
      if (!original.data || original.error) throw new Error("Original indisponível.");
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
    } catch {
      throw new PdfPhotoError([
        {
          number: p.number,
          room: p.room,
          path: p.path,
          reason: "Não foi possível ler ou preparar o arquivo original.",
        },
      ]);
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
    if (stored.error)
      throw new Error(
        "Não foi possível salvar a preparação das fotos. Tente novamente para continuar.",
      );
  }
  return { prepared: photos.length - pending.length + next.length, total: photos.length };
}

/** Lê poucas cópias por vez, na ordem exata do renderizador, sem transferir o cache ao navegador. */
function preparedImageLoader(photos: Photo[], admin: SupabaseClient<Database>): ImageLoader {
  let offset = 0;
  const buffer = new Map<string, Uint8Array>();
  return async (path) => {
    if (!buffer.has(path)) {
      const group = photos.slice(offset, offset + 6);
      const { data, error } = await admin
        .from("inspection_pdf_photo_copies")
        .select("media_id,profile,source_version,jpeg_base64")
        .in(
          "media_id",
          group.map((p) => p.id),
        );
      if (error) throw new Error("Falha ao consultar fotos preparadas.");
      for (const p of group) {
        const row = data.find(
          (c) => c.media_id === p.id && c.profile === p.profile && c.source_version === p.source,
        );
        if (row) buffer.set(p.path, Uint8Array.from(Buffer.from(row.jpeg_base64, "base64")));
      }
      offset += group.length;
    }
    const bytes = buffer.get(path);
    if (!bytes) throw new Error("Foto preparada indisponível. Repita a preparação.");
    buffer.delete(path);
    return { bytes, mime: "image/jpeg" };
  };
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
    const document = await renderOfficialInspection(
      snapshot,
      preparedImageLoader(photos, admin),
      draft,
    );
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
