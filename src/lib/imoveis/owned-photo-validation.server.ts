import type { SupabaseClient } from "@supabase/supabase-js";
import samplePhoto from "@/assets/properties/loft-vila-madalena.jpg?inline";
import {
  analysisImageUrl,
  analyzePhoto,
  decodePublicationRaster,
  recoverPhotoAnalysis,
  renderPhotoVariants,
} from "./photo-treatment.server";
import {
  OWNED_PHOTO_BUCKET,
  persistPublicationJpeg,
  readStoredPhoto,
} from "./owned-photo-storage.server";
import { checksum } from "@/lib/cordial-site/media-derivatives.server";

/** Runs in the same runtime and storage as publication using only a bundled test photo. */
export async function validateOwnedPhotoRuntime(db: SupabaseClient) {
  const started = performance.now();
  const runId = crypto.randomUUID();
  const keys: string[] = [];
  let providerId: string | null = null;
  const photo = await decodePublicationRaster(Buffer.from(samplePhoto.split(",")[1], "base64"));
  const plan = await analyzePhoto(analysisImageUrl(photo), {
    rememberResponse: async (responseId) => {
      providerId = responseId;
    },
  });

  try {
    const results = [];
    for (const brand of ["cordial", "morar"] as const) {
      const variants = await renderPhotoVariants(photo, plan, brand);
      for (const variant of variants) {
        const key = `validation/${runId}/${brand}/${variant.size}.jpg`;
        keys.push(key);
        await persistPublicationJpeg(db, key, variant.bytes, variant.checksum);
        const stored = await readStoredPhoto(db, OWNED_PHOTO_BUCKET, key, variant.bytes.length);
        if (!stored || (await checksum(stored)) !== variant.checksum) {
          throw new Error("Não foi possível verificar o JPEG gravado.");
        }
      }
      results.push({ brand, verified: variants.length, checksum: variants.at(-1)?.checksum });
    }
    const recovery = providerId
      ? await recoverPhotoAnalysis(providerId).then(
          () => "confirmada",
          () => "indisponível",
        )
      : "sem identificação";
    return {
      ok: true,
      validation: "imagem de teste do repositório",
      calls: 1,
      recovery,
      processingMs: Math.round(performance.now() - started),
      results,
      plan,
    };
  } finally {
    if (keys.length) {
      const { error } = await db.storage.from(OWNED_PHOTO_BUCKET).remove(keys);
      if (error) console.warn("[owned_photo_validation_cleanup]", runId);
    }
  }
}
