import { propertySlug } from "./property-slug";
import { z } from "zod";
import { leadSchema } from "./contract";
import { receivedLead } from "./lead-receipt.server";
import { visitForQueue } from "./visit";
import { readSite, summaries, siteDb, siteEnvironment, SiteUnavailable } from "./service.server";
import type { SiteBrand } from "./brand";
import { siteChannel } from "./channel.server";
import {
  publicationAsset,
  publicationPhotoResponse,
} from "@/lib/imoveis/owned-photo-storage.server";
import {
  derivativeKey,
  derivativeOptions,
  derivativeStore,
  resolveDerivative,
  type MediaSize,
} from "./media-derivatives.server";

const headers = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Robots-Tag": "noindex, nofollow",
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
class PayloadTooLarge extends Error {}
/** Per-instance bytes of versioned derivatives; authorization is still checked per request. */
const memoryCache = new Map<string, Uint8Array>();
export const clearMediaMemoryCache = () => memoryCache.clear();
async function readBoundedBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let bytes = 0,
    body = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > 10000) {
        await reader.cancel();
        throw new PayloadTooLarge();
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
    return body + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}
async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export async function limit(
  request: Request,
  category: string,
  max: number,
  brand: SiteBrand = "cordial",
) {
  const channel = siteChannel(brand);
  // Trust only a header set/overwritten by the configured ingress, never arbitrary X-Forwarded-For.
  const trusted = process.env[`${channel.envPrefix}_TRUSTED_IP_HEADER`];
  const ip = trusted ? (request.headers.get(trusted) ?? "unknown") : "shared";
  const salt = process.env[`${channel.envPrefix}_RATE_SECRET`];
  if (!salt) throw new SiteUnavailable();
  const bucket = await digest(`${salt}:${category}:${ip}`);
  const { data, error } = await siteDb().rpc(`${channel.namespace}_take_rate`, {
    _bucket: bucket,
    _limit: max,
    _seconds: 60,
  });
  if (error) throw new SiteUnavailable();
  return data === true;
}
export async function mediaResponse(
  id: string,
  version: string,
  size: string,
  brand: SiteBrand = "cordial",
  request?: Request,
): Promise<Response> {
  if (
    !z.string().uuid().safeParse(id).success ||
    !/^[a-f0-9]{32}$/.test(version) ||
    !["thumb", "card", "full"].includes(size)
  )
    return json({ error: "Imagem não encontrada." }, 404);
  const db = siteDb();
  const enhancement = request && new URL(request.url).searchParams.get("enhancement");
  if (enhancement) {
    const { featuredMediaResponse } = await import("../site-showcase/featured-public.server");
    return featuredMediaResponse(db, brand, id, version, size, enhancement, request);
  }
  const { data, error } = await db
    .from(`${siteChannel(brand).namespace}_authorized_media`)
    .select("storage_path,width,height")
    .eq("id", id)
    .eq("version", version)
    .maybeSingle();
  if (error) throw new SiteUnavailable();
  if (!data) return json({ error: "Imagem não disponível." }, 404);
  if (data.storage_path?.startsWith("owned-photos/")) {
    const asset = publicationAsset(brand, data.storage_path);
    if (!asset) return json({ error: "Imagem não disponível." }, 404);
    return publicationPhotoResponse(
      db,
      data.storage_path,
      asset,
      brand,
      size as MediaSize,
      async () => {
        const { data: current, error: readError } = await db
          .from(`${siteChannel(brand).namespace}_authorized_media`)
          .select("id")
          .eq("id", id)
          .eq("version", version)
          .maybeSingle();
        if (readError) throw new SiteUnavailable();
        return Boolean(current);
      },
      request,
    );
  }
  const etag = `"${version}-${size}-purejs-v2"`;
  // Versioned URL (id/version/size): bytes never change for the same address,
  // so browsers and the CDN may keep them. Withdrawal removes the URL from pages
  // and the authorization lookup above turns the address into a 404.
  const cacheHeaders = {
    ...headers,
    // Browser-only: no shared cache can keep serving a withdrawn version.
    "Cache-Control": "private, max-age=86400, immutable",
    ETag: etag,
  };
  if (request?.headers.get("If-None-Match") === etag)
    return new Response(null, { status: 304, headers: cacheHeaders });
  const key = derivativeKey(brand, id, version, size as MediaSize);
  const memo = memoryCache.get(key);
  const output =
    memo ??
    (await resolveDerivative(key, derivativeStore(db), async () => {
      const { data: blob, error: storageError } = await db.storage
        .from("property-images")
        .download(data.storage_path);
      if (storageError || !blob) throw new Error("Original unavailable");
      if (blob.size > 25 * 1024 * 1024) throw new Error("Invalid original");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      // Pure JS: the published runtime cannot load the Photon WASM module.
      const { decodeRaster, resizeRaster, encodeJpeg } =
        await import("@/lib/imoveis/watermark-purejs.server");
      const type = bytes[0] === 0x89 && bytes[1] === 0x50 ? "image/png" : "image/jpeg";
      let photo;
      try {
        photo = decodeRaster(bytes, type);
      } catch {
        throw new Error("Invalid original");
      }
      if (photo.width * photo.height > 60_000_000) throw new Error("Invalid original");
      const options = derivativeOptions(size as MediaSize);
      const width = Math.min(options.width, photo.width);
      const resized =
        width === photo.width
          ? photo
          : resizeRaster(
              photo,
              width,
              Math.max(1, Math.round((photo.height * width) / photo.width)),
            );
      return new Uint8Array(encodeJpeg(resized, options.quality));
    }));
  if (!memo) {
    memoryCache.set(key, output);
    while (memoryCache.size > 60) memoryCache.delete(memoryCache.keys().next().value!);
  }
  // Recheck after asynchronous storage/encoding. A memory hit has no intervening
  // await after this request's fresh authorization, just like the 304 path above.
  if (!memo) {
    const { data: stillAuthorized, error: authorizationError } = await db
      .from(`${siteChannel(brand).namespace}_authorized_media`)
      .select("id")
      .eq("id", id)
      .eq("version", version)
      .maybeSingle();
    if (authorizationError) throw new SiteUnavailable();
    if (!stillAuthorized) return json({ error: "Imagem não disponível." }, 404);
  }
  // Re-encoding strips EXIF/GPS. No new watermark is applied to an already approved image.
  return new Response(new Blob([new Uint8Array(output)], { type: "image/jpeg" }), {
    headers: { ...cacheHeaders, "Content-Type": "image/jpeg", "Content-Disposition": "inline" },
  });
}
export async function videoResponse(
  request: Request,
  id: string,
  version: string,
  brand: SiteBrand = "cordial",
) {
  if (
    brand !== "cordial" ||
    !z.string().uuid().safeParse(id).success ||
    !/^[a-f0-9]{32}$/.test(version)
  )
    return json({ error: "Vidéo não disponível." }, 404);
  const range = request.headers.get("Range");
  if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range))
    return json({ error: "Faixa inválida." }, 416);
  const db = siteDb();
  const authorized = () =>
    db
      .from("cordial_site_authorized_videos")
      .select("storage_path,size_bytes")
      .eq("id", id)
      .eq("version", version)
      .maybeSingle();
  const selected = await authorized();
  if (selected.error) throw new SiteUnavailable();
  if (!selected.data) return json({ error: "Vídeo não disponível." }, 404);
  const signed = await db.storage
    .from("property-videos")
    .createSignedUrl(selected.data.storage_path, 60);
  if (signed.error || !signed.data)
    return json({ error: "Vídeo temporariamente indisponível." }, 503);
  // The signed storage URL stays server-side. Range requests pass through the same authorization gate.
  const upstream = await fetch(signed.data.signedUrl, {
    headers: range ? { Range: range } : {},
    signal: request.signal,
    redirect: "error",
  });
  if (upstream.status === 416) {
    await upstream.body?.cancel();
    return json({ error: "Faixa inválida." }, 416);
  }
  if (
    !upstream.ok ||
    ![200, 206].includes(upstream.status) ||
    !upstream.headers.get("content-type")?.startsWith("video/mp4")
  ) {
    await upstream.body?.cancel();
    return json({ error: "Vídeo temporariamente indisponível." }, 503);
  }
  const final = await authorized();
  if (final.error || !final.data) {
    await upstream.body?.cancel();
    return json({ error: "Vídeo não disponível." }, 404);
  }
  const responseHeaders = new Headers({
    ...headers,
    "Content-Type": "video/mp4",
    "Content-Disposition": "inline",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
  });
  for (const name of ["Content-Length", "Content-Range"]) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}
function xml(value: string) {
  return value.replace(
    /[<>&"']/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!,
  );
}
export async function sitemap(brand: SiteBrand = "cordial") {
  const channel = siteChannel(brand);
  const env = siteEnvironment(brand);
  if (!env.indexable || !env.canonicalOrigin) return new Response("", { status: 404, headers });
  const db = siteDb();
  const urls: string[] = [];
  const lastmod = new Map<string, string>();
  let cursor: string | undefined;
  while (true) {
    let q = db
      .from(`${channel.namespace}_eligible`)
      .select("public_id,published_at,public_reference,operacao,tipo,cidade,bairro,dormitorios")
      .order("public_id")
      .limit(500);
    if (cursor) q = q.gt("public_id", cursor);
    const { data, error } = await q;
    if (error) throw new SiteUnavailable();
    if (!data?.length) break;
    for (const p of data) {
      const path = `/imovel/${propertySlug({
        id: p.public_id,
        reference: p.public_reference,
        operation: p.operacao,
        type: p.tipo,
        city: p.cidade,
        district: p.bairro,
        bedrooms: p.dormitorios,
      })}`;
      urls.push(path);
      if (p.published_at) lastmod.set(path, String(p.published_at).slice(0, 10));
    }
    cursor = data.at(-1)!.public_id;
  }
  let pageCursor: string | undefined;
  while (true) {
    let q = db
      .from(`${channel.namespace}_pages`)
      .select("slug,kind")
      .eq("published", true)
      .order("slug")
      .limit(500);
    if (pageCursor) q = q.gt("slug", pageCursor);
    const { data, error } = await q;
    if (error) throw new SiteUnavailable();
    if (!data?.length) break;
    urls.push(
      ...data.map((p) => (p.kind === "news" ? `/noticias/${p.slug}` : `/informacoes/${p.slug}`)),
    );
    pageCursor = data.at(-1)!.slug;
  }
  const paths = [
    "/",
    "/bairros",
    "/sobre",
    "/contato",
    "/financiamento",
    "/correspondente",
    "/noticias",
    ...urls,
  ];
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${xml(env.canonicalOrigin! + p)}</loc>${lastmod.has(p) ? `<lastmod>${lastmod.get(p)}</lastmod>` : ""}</url>`).join("")}</urlset>`,
    { headers: { ...headers, "Content-Type": "application/xml; charset=utf-8" } },
  );
}
export async function handleSiteRequest(
  request: Request,
  brand: SiteBrand = "cordial",
): Promise<Response> {
  const channel = siteChannel(brand);
  try {
    const url = new URL(request.url);
    if (!url.pathname.startsWith(`${channel.api}/`)) return json({ error: "Não encontrado." }, 404);
    const route = url.pathname.slice(channel.api.length + 1);
    if (url.search.length > 4000) return json({ error: "Consulta inválida." }, 400);
    if (request.method === "GET") {
      if (route === "bootstrap" && !process.env.SUPABASE_SERVICE_ROLE_KEY)
        return json(await readSite("bootstrap", null, brand, request.signal, url.origin));
      if (!(await limit(request, "read", 240, brand)))
        return json({ error: "Muitas consultas. Aguarde um minuto." }, 429);
      if (route === "sitemap.xml") return sitemap(brand);
      if (route.startsWith("media/")) {
        const [, id, version, size, ...rest] = route.split("/");
        if (rest.length) return json({ error: "Não encontrado." }, 404);
        return mediaResponse(id ?? "", version ?? "", size ?? "", brand, request);
      }
      if (route.startsWith("showcase/")) {
        const [, weekId, checksum, ...rest] = route.split("/");
        if (rest.length) return json({ error: "Não encontrado." }, 404);
        return showcaseResponse(weekId ?? "", checksum ?? "", brand);
      }
      if (route.startsWith("video/")) {
        const [, id, version, ...rest] = route.split("/");
        if (rest.length) return json({ error: "Não encontrado." }, 404);
        return videoResponse(request, id ?? "", version ?? "", brand);
      }
      if (
        ![
          "bootstrap",
          "properties",
          "detail",
          "detail-state",
          "pages",
          "page",
          "count",
          "facets",
          "summaries",
          "gallery",
          "videos",
          "tours",
          "showcase",
          "featured",
        ].includes(route)
      )
        return json({ error: "Não encontrado." }, 404);
      return json(
        await readSite(
          route,
          JSON.parse(url.searchParams.get("input") ?? "null"),
          brand,
          request.signal,
          url.origin,
        ),
      );
    }
    if (request.method !== "POST" || (route !== "leads" && route !== "recommendations"))
      return json({ error: "Método não permitido." }, 405);
    const origin = request.headers.get("Origin");
    if (!origin || origin !== url.origin) return json({ error: "Origem inválida." }, 403);
    if (!request.headers.get("Content-Type")?.startsWith("application/json"))
      return json({ error: "Formato inválido." }, 415);
    if (Number(request.headers.get("Content-Length") ?? 0) > 10000)
      return json({ error: "Mensagem muito longa." }, 413);
    const body = await readBoundedBody(request);
    if (body.length > 10000) return json({ error: "Mensagem muito longa." }, 413);
    if (route === "recommendations") {
      const { recommend } = await import("./recommendations.server");
      const result = await recommend(JSON.parse(body), brand, request.signal, url.origin);
      return result ? json(result) : json({ error: "Aguarde um minuto." }, 429);
    }
    let lead = leadSchema.parse(JSON.parse(body));
    if (!(await limit(request, "lead", 5, brand)))
      return json({ error: "Aguarde um minuto antes de tentar novamente." }, 429);
    if (lead.visit && lead.propertyId) {
      const { items } = await summaries([lead.propertyId], brand, request.signal);
      const resolved = visitForQueue(lead, items[0], brand);
      if (!resolved)
        return json(
          {
            error:
              "O anúncio mudou ou saiu do catálogo. Confira a ficha antes de solicitar uma visita.",
          },
          409,
        );
      lead = resolved;
    }
    const fingerprint = await digest(
      `${process.env[`${channel.envPrefix}_RATE_SECRET`]}:${lead.phone.replace(/\D/g, "")}:${lead.kind}:${lead.propertyId ?? ""}:${lead.message}`,
    );
    const db = siteDb();
    const { data, error } = await db.rpc(`${channel.namespace}_submit_lead`, {
      _lead: lead,
      _fingerprint: fingerprint,
    });
    if (error || data !== "received") throw new SiteUnavailable();
    if (request.headers.get("X-Site-Audience") !== "1") return receivedLead(headers);
    return receivedLead(headers, async () => {
      const {
        audienceEnvironment,
        audienceRequestIp,
        isAudienceHost,
        makeAudienceFormProof,
        resolveAudienceSettings,
      } = await import("../site-audience/privacy.server");
      const settings =
        isAudienceHost(request, brand, "leads") && audienceRequestIp(request, audienceEnvironment())
          ? await resolveAudienceSettings(brand)
          : null;
      if (
        settings &&
        request.headers.get("X-Site-Audience-Policy") === settings.config.policyVersion
      ) {
        // The existing RPC also reports success when a matching message was
        // deduplicated under a different nonce, which adds no audience event.
        const persisted = await db
          .from(`${channel.namespace}_leads`)
          .select("request_id")
          .eq("request_id", lead.requestId)
          .abortSignal(AbortSignal.timeout(1000))
          .maybeSingle();
        if (!persisted.error && persisted.data) {
          return makeAudienceFormProof(settings, persisted.data.request_id, lead.propertyId);
        }
      }
      return undefined;
    });
  } catch (error) {
    if (error instanceof PayloadTooLarge) return json({ error: "Mensagem muito longa." }, 413);
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return json({ error: "Confira os campos informados e tente novamente." }, 400);
    // Never log payloads, owners, storage paths, credentials or arbitrary database errors.
    return json(
      {
        error: "O serviço está temporariamente indisponível. Sua mensagem permanece no formulário.",
      },
      503,
    );
  }
}

async function showcaseResponse(
  weekId: string,
  checksum: string,
  brand: SiteBrand,
): Promise<Response> {
  if (!z.string().uuid().safeParse(weekId).success || !/^[a-f0-9]{32}$/.test(checksum))
    return json({ error: "Imagem não encontrada." }, 404);
  const db = siteDb();
  const { activeShowcase } = await import("./showcase.server");
  const active = await activeShowcase(db, brand);
  // Serve somente a edição da semana ativa com imóvel e foto ainda publicados.
  if (
    !active ||
    !active.edited ||
    active.weekId !== weekId ||
    active.checksum !== checksum ||
    !active.storagePath
  )
    return json({ error: "Imagem não disponível." }, 404);
  const { data: blob, error } = await db.storage
    .from(`${brand}-showcase`)
    .download(active.storagePath);
  if (error || !blob) return json({ error: "Imagem não disponível." }, 404);
  return new Response(blob, {
    headers: {
      ...headers,
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=300, must-revalidate",
      "Content-Disposition": "inline",
      ETag: `"${checksum}"`,
    },
  });
}
