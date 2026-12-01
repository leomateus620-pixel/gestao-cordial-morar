import { z } from "zod";
import type { Raster } from "./watermark-purejs.server";

export const tonePlanSchema = z
  .object({
    exposure: z.number().min(-0.25).max(0.55),
    contrast: z.number().min(0.94).max(1.12),
    saturation: z.number().min(0.94).max(1.12),
    warmth: z.number().min(-0.04).max(0.04),
    shadows: z.number().min(0).max(0.08),
    sharpness: z.number().min(0).max(0.35),
    reason: z.string().min(1).max(240),
    focalX: z.number().min(0).max(1).optional(),
    focalY: z.number().min(0).max(1).optional(),
  })
  .strict();
export type TonePlan = z.infer<typeof tonePlanSchema>;

/** Photometric adjustments only. No pixel changes position; there is no generative image step. */
export function applyTone(source: Raster, input: TonePlan): Raster {
  const plan = tonePlanSchema.parse(input);
  const { width, height } = source;
  if (!width || !height || source.data.length !== width * height * 4)
    throw new Error("Foto inválida.");
  const out = new Uint8Array(source.data.length);
  const curve = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    const value = i / 255;
    // Smooth midtone exposure preserves black/white endpoints and highlight detail.
    const exposed = Math.pow(value, 2 ** -plan.exposure);
    const contrast = (exposed - 0.5) * (plan.contrast - 1) * 4 * exposed * (1 - exposed);
    curve[i] = exposed + contrast + plan.shadows * 4 * value * (1 - value) ** 3;
  }
  const byte = (v: number) => Math.round(Math.max(0, Math.min(255, v)));
  for (let i = 0; i < source.data.length; i += 4) {
    const red = curve[source.data[i]];
    const g = curve[source.data[i + 1]];
    const blue = curve[source.data[i + 2]];
    const colorWeight = Math.min(1, 6 * (1 - Math.max(red, g, blue)));
    const r = red * (1 + plan.warmth * colorWeight);
    const b = blue * (1 - plan.warmth * colorWeight);
    const saturation = 1 + (plan.saturation - 1) * colorWeight;
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    out[i] = byte((y + (r - y) * saturation) * 255);
    out[i + 1] = byte((y + (g - y) * saturation) * 255);
    out[i + 2] = byte((y + (b - y) * saturation) * 255);
    out[i + 3] = source.data[i + 3];
  }
  if (plan.sharpness === 0) return { width, height, data: out };
  const sharp = out.slice();
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const at = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const value = out[at + c];
        const blur =
          (out[at - 4 + c] + out[at + 4 + c] + out[at - width * 4 + c] + out[at + width * 4 + c]) /
          4;
        sharp[at + c] = byte(value + Math.max(-6, Math.min(6, (value - blur) * plan.sharpness)));
      }
    }
  return { width, height, data: sharp };
}
