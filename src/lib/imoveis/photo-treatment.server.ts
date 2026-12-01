import { checksum } from "@/lib/cordial-site/media-derivatives.server";
import { applyTone, tonePlanSchema, type TonePlan } from "./photo-treatment";
import { WATERMARK_LIMITS, type PublishTarget } from "./watermark-config";
import {
  detectImageType,
  loadPhoton,
  readExifOrientation,
  watermarkRaster,
} from "./watermark.server";
import {
  decodeRaster,
  encodeJpeg,
  orient,
  resizeRaster,
  type Raster,
} from "./watermark-purejs.server";

export const PHOTO_ANALYSIS_MODEL = "openai/gpt-6-astra";
const responsesUrl = "https://ai.gateway.lovable.dev/v1/responses";

export class PhotoAnalysisUncertain extends Error {}
export class PhotoAnalysisRejected extends Error {
  constructor(
    message: string,
    public retryAfter: number | null,
  ) {
    super(message);
  }
}
export class InvalidPublicationPhoto extends Error {}

const toneProperties = {
  exposure: { type: "number", minimum: -0.25, maximum: 0.55 },
  contrast: { type: "number", minimum: 0.94, maximum: 1.12 },
  saturation: { type: "number", minimum: 0.94, maximum: 1.12 },
  warmth: { type: "number", minimum: -0.04, maximum: 0.04 },
  shadows: { type: "number", minimum: 0, maximum: 0.08 },
  sharpness: { type: "number", minimum: 0, maximum: 0.35 },
  reason: { type: "string", minLength: 1, maxLength: 240 },
};
const guidance =
  "Analise esta foto de um imóvel e forneça apenas parâmetros para um filtro fotográfico determinístico, sutil e fiel. Preserve as cores dos materiais, todos os objetos, o estado de conservação (rachaduras, manchas e desgaste), perspectiva, céu e vista de janelas. Fotos bem expostas devem ficar próximas do neutro. Em interiores escuros prefira abrir sombras (shadows de 0 a 0.08) e ajustar meios-tons (exposure em EV); proteja altas luzes e evite HDR, halos e perda de detalhes. Contrast e saturation têm neutro 1; warmth e sharpness têm neutro 0. Não proponha geração, retoque localizado ou recorte. Dê o motivo em português em até 240 caracteres.";

export function photoAnalysisHeaders() {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) throw new Error("IA não configurada.");
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${key}`,
    "Lovable-API-Key": key,
    "X-Lovable-AIG-SDK": "fetch",
  };
}

type AnalysisOptions = {
  rememberResponse: (id: string) => Promise<void>;
};

const responseId = (id: unknown): id is string =>
  typeof id === "string" && /^[\w-]{4,180}$/.test(id);

function readPlan(raw: string): TonePlan {
  try {
    return tonePlanSchema.parse(JSON.parse(raw));
  } catch {
    throw new PhotoAnalysisRejected("A IA concluiu sem devolver um ajuste válido.", null);
  }
}

type ResponseOutput = {
  output?: { content?: { type?: string; text?: string }[] }[];
};
function outputText(response?: ResponseOutput) {
  return (response?.output ?? [])
    .flatMap((item) => item.content ?? [])
    .filter((part) => part.type === "output_text")
    .map((part) => part.text ?? "")
    .join("");
}

function retryAfter(response: Response, fallback: number) {
  const raw = response.headers.get("Retry-After");
  const seconds =
    raw && /^\d+$/.test(raw) ? Number(raw) : raw ? (Date.parse(raw) - Date.now()) / 1000 : 0;
  return Math.max(fallback, Math.min(86_400, Number.isFinite(seconds) ? Math.ceil(seconds) : 0));
}

/** The shared vision request chooses tone only. The pixels are rendered by our code. */
export async function analyzePhoto(url: string, options?: AnalysisOptions): Promise<TonePlan> {
  const headers = photoAnalysisHeaders();
  const properties = options
    ? {
        ...toneProperties,
        focalX: { type: "number", minimum: 0, maximum: 1 },
        focalY: { type: "number", minimum: 0, maximum: 1 },
      }
    : toneProperties;
  let response: Response;
  try {
    response = await fetch(responsesUrl, {
      method: "POST",
      signal: AbortSignal.timeout(75_000),
      headers,
      body: JSON.stringify({
        model: PHOTO_ANALYSIS_MODEL,
        stream: true,
        store: Boolean(options),
        reasoning: { effort: "low" },
        input: [
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: options
                  ? guidance +
                    " Indique focalX e focalY como a posição de interesse no enquadramento (0 a 1, da esquerda para a direita e de cima para baixo). Use 0.5 quando a composição não pedir deslocamento."
                  : guidance,
              },
              { type: "input_image", image_url: url, detail: "low" },
            ],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "faithful_photo_treatment",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              properties,
              required: Object.keys(properties),
            },
          },
        },
      }),
    });
  } catch {
    throw new PhotoAnalysisUncertain("A conexão com a IA foi interrompida.");
  }
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 429 || response.status === 402) {
      const credits = response.status === 402;
      throw new PhotoAnalysisRejected(
        credits ? "Créditos de IA insuficientes." : "Limite de chamadas da IA atingido.",
        retryAfter(response, credits ? 3600 : 60),
      );
    }
    if ([400, 401, 403, 404, 413, 415, 422].includes(response.status))
      throw new PhotoAnalysisRejected("A IA recusou a solicitação de análise.", null);
    throw new PhotoAnalysisUncertain("A IA não confirmou o recebimento da análise.");
  }
  if (!response.body) throw new PhotoAnalysisUncertain("A IA respondeu sem corpo.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let output = "";
  let savedId: string | undefined;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      if (buffer.length > 256_000 || output.length > 8_000)
        throw new PhotoAnalysisUncertain("A resposta da IA excedeu o limite.");
      let boundary: RegExpExecArray | null;
      while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
        const data = buffer
          .slice(0, boundary.index)
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trim())
          .join("\n");
        buffer = buffer.slice(boundary.index + boundary[0].length);
        if (!data || data === "[DONE]") continue;
        const event = JSON.parse(data);
        if (options && !savedId && responseId(event.response?.id)) {
          await options.rememberResponse(event.response.id);
          savedId = event.response.id;
        }
        if (event.type === "response.output_text.delta") output += event.delta ?? "";
        if (event.type === "response.completed")
          return readPlan(outputText(event.response) || output);
        if (event.type === "response.failed" || event.type === "response.incomplete")
          throw new PhotoAnalysisRejected(
            "A IA encerrou a análise sem um resultado utilizável.",
            null,
          );
        if (event.type === "error") throw new PhotoAnalysisUncertain("A IA interrompeu a análise.");
      }
      if (done) break;
    }
  } catch (error) {
    if (error instanceof PhotoAnalysisRejected) throw error;
    throw new PhotoAnalysisUncertain("A resposta da IA foi interrompida.");
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  throw new PhotoAnalysisUncertain("A IA não confirmou a conclusão da análise.");
}

/** Recover an accepted request without opening another billable operation. */
export async function recoverPhotoAnalysis(id: string): Promise<TonePlan> {
  if (!responseId(id))
    throw new PhotoAnalysisUncertain("A análise ficou sem identificação no provedor.");
  const headers = photoAnalysisHeaders();
  let response: Response;
  try {
    response = await fetch(`${responsesUrl}/${encodeURIComponent(id)}`, {
      headers,
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new PhotoAnalysisUncertain("Ainda não foi possível consultar a análise no provedor.");
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new PhotoAnalysisUncertain("O provedor ainda não devolveu o resultado da análise.");
  }
  const result = await response.json().catch(() => null);
  if (result?.status === "completed") return readPlan(outputText(result));
  if (
    result?.status === "failed" ||
    result?.status === "incomplete" ||
    result?.status === "cancelled"
  )
    throw new PhotoAnalysisRejected(
      "O provedor confirmou que a análise terminou sem resultado.",
      null,
    );
  throw new PhotoAnalysisUncertain("A análise ainda não foi concluída no provedor.");
}

function fit(source: Raster, edge: number) {
  const scale = Math.min(1, edge / Math.max(source.width, source.height));
  return scale === 1
    ? source
    : resizeRaster(
        source,
        Math.max(1, Math.round(source.width * scale)),
        Math.max(1, Math.round(source.height * scale)),
      );
}

export async function decodePublicationRaster(source: Uint8Array): Promise<Raster> {
  const type = detectImageType(source);
  if (!type || source.length > WATERMARK_LIMITS.maxBytes)
    throw new InvalidPublicationPhoto(
      "Arquivo de foto inválido. Substitua a foto por um JPEG, PNG ou WebP válido.",
    );
  try {
    let raster: Raster;
    if (type === "image/webp") {
      const { PhotonImage } = await loadPhoton();
      const decoded = PhotonImage.new_from_byteslice(source);
      try {
        raster = {
          width: decoded.get_width(),
          height: decoded.get_height(),
          data: decoded.get_raw_pixels(),
        };
      } finally {
        decoded.free();
      }
    } else {
      if (type === "image/png") {
        const header = new DataView(source.buffer, source.byteOffset, source.byteLength);
        if (header.getUint32(16) * header.getUint32(20) > 12_000_000) throw new Error("large");
      }
      raster = decodeRaster(source, type, 12);
    }
    if (!raster.width || !raster.height || raster.width * raster.height > 12_000_000)
      throw new Error("large");
    const scaled = fit(raster, 1920);
    return type === "image/jpeg" ? orient(scaled, readExifOrientation(source)) : scaled;
  } catch {
    throw new InvalidPublicationPhoto(
      "Não foi possível ler a foto. Selecione um JPEG ou PNG de até 12 megapixels.",
    );
  }
}

export const PUBLICATION_PHOTO_SIZES = ["thumb", "card", "full"] as const;
export type PublicationPhotoSize = (typeof PUBLICATION_PHOTO_SIZES)[number];
export type PhotoVariants = Record<
  PublicationPhotoSize,
  {
    checksum: string;
    width: number;
    height: number;
    bytes: number;
  }
>;

/** No crop or generated pixels. The watermark is composed once before making the sizes. */
export async function renderPhotoVariants(source: Raster, plan: TonePlan, brand?: PublishTarget) {
  const adjusted = applyTone(source, plan);
  if (brand) await watermarkRaster(adjusted, brand);
  return Promise.all(
    (
      [
        ["thumb", 480, 82],
        ["card", 960, 84],
        ["full", 1920, 88],
      ] as const
    ).map(async ([size, edge, quality]) => {
      const { width, height, data } = fit(adjusted, edge);
      const bytes = encodeJpeg({ width, height, data }, quality);
      return { size, width, height, bytes, checksum: await checksum(bytes) };
    }),
  );
}

export function analysisImageUrl(source: Raster) {
  const bytes = encodeJpeg(fit(source, 640), 80);
  return `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`;
}
