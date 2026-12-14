import type { SupabaseClient } from "@supabase/supabase-js";
import { isUnsafeStoragePath } from "./media-path-rule";
import { z } from "zod";
import { checksum } from "@/lib/cordial-site/media-derivatives.server";
import { WATERMARK_LIMITS } from "./watermark-config";
import { encodeJpeg } from "./watermark-purejs.server";
import { tonePlanSchema } from "./photo-treatment";
import {
  analysisImageUrl,
  analyzePhoto,
  decodePublicationRaster,
  InvalidPublicationPhoto,
  PhotoAnalysisRejected,
  PhotoAnalysisUncertain,
  recoverPhotoAnalysis,
  renderPhotoVariants,
} from "./photo-treatment.server";
import {
  OWNED_PHOTO_BUCKET,
  PhotoStorageError,
  persistPublicationJpeg,
  publicationPrefix,
  readStoredPhoto,
} from "./owned-photo-storage.server";

const analysisSchema = z.object({
  id: z.string().uuid(),
  source_path: z.string(),
  source_checksum: z.string().nullable(),
  provider_id: z.string().nullable(),
  attempts: z.number().int(),
  treatment_version: z.literal("faithful-tone-v2"),
  plan: tonePlanSchema.nullable(),
});
type Analysis = z.infer<typeof analysisSchema>;
const claimSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("analysis"), analysis: analysisSchema }),
  z.object({
    kind: z.literal("render"),
    id: z.string().uuid(),
    brand: z.enum(["cordial", "morar"]),
    attempts: z.number().int(),
    analysis: analysisSchema,
  }),
]);

const maxAttempts = 5;
const backoff = (attempts: number) => Math.min(900, 15 * 2 ** attempts);
const masterPath = (id: string) => `owned-photos/source/${id}.jpg`;
const masterLimit = 10 * 1024 * 1024;
const message = (error: unknown) =>
  error instanceof Error ? error.message.slice(0, 200) : "O tratamento não foi concluído.";

async function prepareOriginal(db: SupabaseClient, photo: Analysis) {
  if (!photo.source_path || photo.source_path.startsWith("/") || isUnsafeStoragePath(photo.source_path))
    throw new InvalidPublicationPhoto(
      "Original indisponível. Substitua a foto pelo arquivo sem marca-d’água.",
    );
  const original = await readStoredPhoto(
    db,
    "property-images",
    photo.source_path,
    WATERMARK_LIMITS.maxBytes,
  );
  if (!original) throw new InvalidPublicationPhoto("Foto acima do tamanho máximo permitido.");
  if (
    photo.source_checksum &&
    /^[a-f\d]{64}$/i.test(photo.source_checksum) &&
    (await checksum(original)) !== photo.source_checksum.toLowerCase()
  )
    throw new InvalidPublicationPhoto("O arquivo original mudou. Envie a foto novamente.");
  const source = await decodePublicationRaster(original);
  const master = encodeJpeg(source, 94);
  await persistPublicationJpeg(db, masterPath(photo.id), master, await checksum(master));

  return source;
}

async function runAnalysis(db: SupabaseClient, photo: Analysis, lease: string) {
  const rpc = "owned_photo_finish_analysis";
  const finish = async (
    state: "ready" | "queued" | "retry" | "failed" | "uncertain",
    extra: {
      _plan?: z.infer<typeof tonePlanSchema>;
      _error?: string;
      _delay?: number;
      _supplier_rejected?: boolean;
    } = {},
  ) => {
    const { data, error } = await db.rpc(rpc, {
      _id: photo.id,
      _lease: lease,
      _state: state,
      ...extra,
    });
    if (error) throw new Error("Não foi possível registrar o resultado da análise.");
    return data ? state : "expired";
  };
  let providerId = photo.provider_id;
  let submitted = Boolean(providerId);
  let plan: z.infer<typeof tonePlanSchema>;
  try {
    if (providerId) {
      plan = await recoverPhotoAnalysis(providerId);
    } else {
      const source = await prepareOriginal(db, photo);
      const url = analysisImageUrl(source);
      const begin = await db.rpc("owned_photo_begin_analysis", { _id: photo.id, _lease: lease });
      if (begin.error)
        return finish("failed", { _error: "Não foi possível confirmar a reserva da análise." });
      if (begin.data !== true) return finish("queued", { _delay: 15 });
      submitted = true;
      plan = await analyzePhoto(url, {
        rememberResponse: async (id) => {
          const { data, error } = await db
            .from("owned_photo_analysis")
            .update({ provider_id: id })
            .eq("id", photo.id)
            .eq("lease", lease)
            .eq("state", "running")
            .select("id")
            .maybeSingle();
          if (error || !data) throw new Error("Não foi possível registrar a resposta de IA.");
          providerId = id;
        },
      });
    }
  } catch (error) {
    const _error = message(error);
    const moreAttempts = photo.attempts < maxAttempts;
    if (error instanceof PhotoAnalysisRejected) {
      if (error.retryAfter !== null)
        return finish(moreAttempts ? "retry" : "failed", {
          _error,
          _delay: Math.max(backoff(photo.attempts), error.retryAfter),
          _supplier_rejected: true,
        });
      return finish("failed", { _error });
    }
    if (submitted || error instanceof PhotoAnalysisUncertain)
      return finish(providerId && moreAttempts ? "retry" : "uncertain", {
        _error,
        _delay: backoff(photo.attempts),
      });
    if (error instanceof InvalidPublicationPhoto || !moreAttempts)
      return finish("failed", { _error });
    return finish("retry", { _error, _delay: backoff(photo.attempts) });
  }
  // If the write fails after a completed response, the expired lease uses GET with the saved ID.
  return finish("ready", { _plan: plan });
}

async function runRender(
  db: SupabaseClient,
  job: Extract<z.infer<typeof claimSchema>, { kind: "render" }>,
  lease: string,
) {
  let variants: Record<string, { width: number; height: number; checksum: string; bytes: number }>;
  try {
    if (!job.analysis.plan) throw new Error("A análise da foto está indisponível.");
    const raster = await readStoredPhoto(
      db,
      OWNED_PHOTO_BUCKET,
      masterPath(job.analysis.id),
      masterLimit,
    )
      .then((bytes) => {
        if (!bytes) throw new Error("A cópia de processamento está indisponível.");
        return decodePublicationRaster(bytes);
      })
      .catch(async (error) => {
        if (!(error instanceof PhotoStorageError) || !error.missing) throw error;
        await prepareOriginal(db, job.analysis);
        const bytes = await readStoredPhoto(
          db,
          OWNED_PHOTO_BUCKET,
          masterPath(job.analysis.id),
          masterLimit,
        );
        if (!bytes) throw new Error("A cópia de processamento está indisponível.");
        return decodePublicationRaster(bytes);
      });
    const rendered = await renderPhotoVariants(raster, job.analysis.plan, job.brand);
    const prefix = publicationPrefix(job.brand, job.id);
    variants = {};
    for (const { size, bytes, width, height, checksum: hash } of rendered) {
      await persistPublicationJpeg(db, `${prefix}/${size}.jpg`, bytes, hash);
      variants[size] = { width, height, checksum: hash, bytes: bytes.byteLength };
    }
  } catch (error) {
    const state = job.attempts < maxAttempts ? "retry" : "failed";
    const persisted = await db.rpc("owned_photo_finish_asset", {
      _id: job.id,
      _lease: lease,
      _state: state,
      _error: message(error),
      _delay: backoff(job.attempts),
    });
    if (persisted.error) throw new Error("Não foi possível registrar a falha da foto.");
    return persisted.data ? state : "expired";
  }
  const published = await db.rpc("owned_photo_finish_asset", {
    _id: job.id,
    _lease: lease,
    _state: "ready",
    _variants: variants,
  });
  if (published.error) throw new Error("Não foi possível confirmar a foto tratada.");
  return published.data ? "ready" : "expired";
}

export async function runOwnedPhotoWorker(db: SupabaseClient) {
  if (!process.env.LOVABLE_API_KEY) return { skipped: "provider_unconfigured" };
  const lease = crypto.randomUUID();
  const { data, error } = await db.rpc("owned_photo_claim", { _lease: lease });
  if (error) throw new Error("Não foi possível reservar a próxima foto.");
  if (!data) return { processed: false };
  const job = claimSchema.parse(data);
  const state =
    job.kind === "analysis"
      ? await runAnalysis(db, job.analysis, lease)
      : await runRender(db, job, lease);
  return { processed: true, kind: job.kind, state };
}
