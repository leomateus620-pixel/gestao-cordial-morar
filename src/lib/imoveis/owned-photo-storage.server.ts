import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { checksum } from "@/lib/cordial-site/media-derivatives.server";
import type { SiteBrand } from "@/lib/cordial-site/brand";
import type { PublicationPhotoSize } from "./photo-treatment.server";

export const OWNED_PHOTO_BUCKET = "owned-publication-photos";
export const publicationPrefix = (brand: SiteBrand, asset: string) =>
  `owned-photos/${brand}/${asset}`;
export const publicationAsset = (brand: SiteBrand, path: string) => {
  const prefix = `owned-photos/${brand}/`;
  const id = path.startsWith(prefix)
    ? z.string().uuid().safeParse(path.slice(prefix.length))
    : null;
  return id?.success ? id.data : null;
};
const variantSchema = z.object({
  checksum: z.string().regex(/^[a-f0-9]{64}$/),
  bytes: z
    .number()
    .int()
    .min(4)
    .max(10 * 1024 * 1024),
});
export class PhotoStorageError extends Error {
  constructor(public missing: boolean) {
    super("Armazenamento de fotos temporariamente indisponível.");
  }
}
const photoTimeout = () => ({ signal: AbortSignal.timeout(20_000) });

export async function readStoredPhoto(
  db: SupabaseClient,
  bucket: string,
  path: string,
  maxBytes: number,
) {
  const { data, error } = await db.storage.from(bucket).download(path, {}, photoTimeout());
  if (error || !data) {
    const status = String(error?.statusCode ?? "");
    throw new PhotoStorageError(
      status === "404" || (status === "400" && error?.message === "Object not found"),
    );
  }
  if (data.size > maxBytes) return null;
  return new Uint8Array(await data.arrayBuffer());
}

/** Each key is immutable. A retry verifies an accepted PUT before declaring the file ready. */
export async function persistPublicationJpeg(
  db: SupabaseClient,
  path: string,
  bytes: Uint8Array,
  hash: string,
) {
  const upload = await db.storage.from(OWNED_PHOTO_BUCKET).upload(path, new Uint8Array(bytes), {
    upsert: false,
    contentType: "image/jpeg",
    cacheControl: "0",
  });
  if (!upload.error) return;
  const existing = await readStoredPhoto(db, OWNED_PHOTO_BUCKET, path, bytes.length);
  if (!existing || existing.length !== bytes.length || (await checksum(existing)) !== hash)
    throw new Error("Não foi possível confirmar a gravação da foto tratada.");
}

export async function publicationPhotoResponse(
  db: SupabaseClient,
  path: string,
  asset: string,
  brand: SiteBrand,
  size: PublicationPhotoSize,
  authorized: () => Promise<boolean>,
  request?: Request,
) {
  const unavailable = () =>
    new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  const { data, error } = await db
    .from("owned_photo_assets")
    .select("variants")
    .eq("id", asset)
    .eq("brand", brand)
    .eq("state", "ready")
    .maybeSingle();
  const variant = variantSchema.safeParse(data?.variants?.[size]);
  if (error || !variant.success) return unavailable();
  const etag = `"${variant.data.checksum}"`;
  const headers = {
    "Cache-Control": "private, no-cache",
    "Content-Type": "image/jpeg",
    "X-Content-Type-Options": "nosniff",
    ETag: etag,
  };
  if (request?.headers.get("If-None-Match") === etag && (await authorized()))
    return new Response(null, { status: 304, headers });
  try {
    const bytes = await readStoredPhoto(
      db,
      OWNED_PHOTO_BUCKET,
      `${path}/${size}.jpg`,
      variant.data.bytes,
    );
    if (
      !bytes ||
      bytes.length !== variant.data.bytes ||
      (await checksum(bytes)) !== variant.data.checksum
    )
      return unavailable();
    if (!(await authorized()))
      return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
    return new Response(new Uint8Array(bytes), { headers });
  } catch {
    return unavailable();
  }
}
