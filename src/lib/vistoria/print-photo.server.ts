import { decodeRaster, encodeJpeg, orient, resizeRaster } from "../imoveis/watermark-purejs.server";
import { fitWithin, MAX_FALLBACK_PIXELS, readImageHeader } from "./image-prepare";

// Os nomes versionam o cache quando mudam a qualidade, o codec ou a geometria.
export const printProfiles = {
  "regular-1": { side: 1280, quality: 82 },
  "detail-1": { side: 1600, quality: 88 },
  "compact-1": { side: 1024, quality: 75 },
} as const;
export type PrintProfile = keyof typeof printProfiles;

export function printPhoto(bytes: Uint8Array, profile: PrintProfile): Uint8Array {
  const header = readImageHeader(bytes);
  if (!header || header.width * header.height > MAX_FALLBACK_PIXELS)
    throw new Error("Não foi possível decodificar as dimensões da foto com segurança.");
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const png = bytes[0] === 0x89 && bytes[1] === 0x50;
  if (!jpeg && !png) throw new Error("Formato de foto incompatível.");
  let pixels = orient(
    decodeRaster(bytes, jpeg ? "image/jpeg" : "image/png", 16),
    header.orientation,
  );
  const { side, quality } = printProfiles[profile];
  const target = fitWithin(pixels.width, pixels.height, side);
  const fits = target.width === pixels.width && target.height === pixels.height;
  if (!fits) pixels = resizeRaster(pixels, target.width, target.height);
  if (png) {
    // As transparências do PNG ficam sobre o branco do papel.
    for (let i = 0; i < pixels.data.length; i += 4) {
      const a = pixels.data[i + 3] / 255;
      if (a === 1) continue;
      for (let c = 0; c < 3; c++)
        pixels.data[i + c] = Math.round(255 + a * (pixels.data[i + c] - 255));
      pixels.data[i + 3] = 255;
    }
  }
  const encoded = encodeJpeg(pixels, quality);
  return fits && jpeg && header.orientation === 1 && bytes.length <= encoded.length
    ? bytes
    : encoded;
}
