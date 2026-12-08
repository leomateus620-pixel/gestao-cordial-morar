import { externalId, metaGraph } from "./meta.graph.server";
import { AdProviderError } from "./types";
import type { MetaTargetAssets } from "./drafts.model";

export async function readMetaTargetAssets(
  pageId: string,
  token: string,
): Promise<MetaTargetAssets> {
  const endpoint = `/${externalId(pageId)}`;
  const [instagram, whatsapp] = await Promise.all([
    metaGraph<{ id: string; instagram_business_account?: { id: string; username: string } }>(
      endpoint,
      token,
      { fields: "id,instagram_business_account{id,username}" },
    ).catch(() => null),
    metaGraph<{ id: string; has_whatsapp_business_number?: boolean; whatsapp_number?: string }>(
      endpoint,
      token,
      { fields: "id,has_whatsapp_business_number,whatsapp_number" },
    ).catch(() => null),
  ]);
  const identity = instagram?.id === pageId ? instagram.instagram_business_account : undefined;
  const number =
    whatsapp?.id === pageId && whatsapp.has_whatsapp_business_number
      ? whatsapp.whatsapp_number?.replace(/[+ ()-]/g, "")
      : undefined;
  return {
    instagram:
      identity && /^\d{1,80}$/.test(identity.id) && /^[\w.]{1,30}$/.test(identity.username)
        ? identity
        : undefined,
    whatsapp: number && /^[1-9]\d{8,14}$/.test(number) ? number : undefined,
  };
}

export async function searchBrazilMetaRegions(query: string, token: string) {
  const result = await metaGraph<{
    data?: Array<{ key: string; name: string; country_code: string; type: string }>;
  }>("/search", token, {
    type: "adgeolocation",
    q: query,
    country_code: "BR",
    location_types: '["region"]',
    limit: "40",
  });
  if (!Array.isArray(result.data))
    throw new AdProviderError("partial_data", "A Meta não confirmou as regiões.");
  return result.data
    .filter(
      (region) =>
        region.type === "region" && region.country_code === "BR" && /^\d{1,30}$/.test(region.key),
    )
    .map(({ key, name }) => ({ key, name }));
}

export function safeMetaCreativeMedia(value?: string) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      /(^|\.)(fbcdn\.net|cdninstagram\.com)$/.test(url.hostname) &&
      !["access_token", "appsecret_proof", "client_secret"].some((key) => url.searchParams.has(key))
    )
      return url.href;
  } catch {
    /* invalid URL from Meta */
  }
  return null;
}

type SocialSource = "facebook" | "instagram";
export function publicationLinkKey(value: string, source: SocialSource) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    const host = url.hostname.replace(/^(?:www|m)\./, "");
    if (source === "instagram") {
      if (host !== "instagram.com") return null;
      return /^\/(?:p|reel|tv)\/([\w-]+)\/?$/.exec(url.pathname)?.[1] ?? null;
    }
    if (host !== "facebook.com") return null;
    const id =
      url.searchParams.get("story_fbid") ??
      url.searchParams.get("v") ??
      url.pathname.match(/\/(?:posts|videos|reel)\/([\w-]+)\/?$/)?.[1];
    return id && /^[\w-]{1,120}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

function safePublicationPermalink(value: string | undefined, source: SocialSource) {
  const key = value ? publicationLinkKey(value, source) : null;
  if (!key || !value) return null;
  const url = new URL(value);
  const page = url.searchParams.get("id");
  url.search = "";
  url.hash = "";
  if (
    source === "facebook" &&
    (url.pathname === "/permalink.php" || url.pathname === "/story.php")
  ) {
    if (!page || !/^\d{1,80}$/.test(page)) return null;
    url.searchParams.set("story_fbid", key);
    url.searchParams.set("id", page);
  } else if (source === "facebook" && url.pathname === "/watch/") {
    url.searchParams.set("v", key);
  }
  return publicationLinkKey(url.href, source) === key ? url.href : null;
}

export const META_PUBLICATION_PAGE_LIMIT = 8;

export type MetaPublication = {
  id: string;
  caption: string;
  kind: "image" | "video" | "album" | "unknown";
  poster: string | null;
  media: Array<{ type: "image" | "video"; url: string }>;
  permalink: string | null;
};

export async function listMetaPublications(
  token: string,
  pageId: string,
  source: SocialSource,
  instagramId?: string,
  after?: string,
) {
  type InstagramMedia = {
    id: string;
    caption?: string;
    permalink?: string;
    media_type?: string;
    media_url?: string;
    thumbnail_url?: string;
    children?: { data?: InstagramMedia[] };
  };
  type PageMedia = {
    media_type?: string;
    media?: { source?: string; image?: { src?: string } };
    subattachments?: { data?: PageMedia[] };
  };
  type PagePost = {
    id: string;
    message?: string;
    permalink_url?: string;
    full_picture?: string;
    attachments?: { data?: PageMedia[] };
  };
  const instagram = source === "instagram";
  if (instagram && !instagramId)
    throw new AdProviderError("no_permission", "Instagram profissional não confirmado.");
  const page = await metaGraph<{
    data?: Array<InstagramMedia | PagePost>;
    paging?: { next?: string; cursors?: { after?: string } };
  }>(
    instagram ? `/${externalId(instagramId!)}/media` : `/${externalId(pageId)}/published_posts`,
    token,
    {
      limit: "24",
      ...(after ? { after } : {}),
      fields: instagram
        ? "id,caption,permalink,media_type,media_url,thumbnail_url,children{media_type,media_url,thumbnail_url}"
        : "id,message,permalink_url,full_picture,attachments{media_type,media,subattachments{media_type,media}}",
    },
  );
  if (!Array.isArray(page.data))
    throw new AdProviderError("partial_data", "Resposta de publicações incompleta.");
  const entries: MetaPublication[] = page.data.flatMap((raw) => {
    if (instagram) {
      const post = raw as InstagramMedia;
      if (!/^\d{1,80}$/.test(post.id)) return [];
      const pieces = post.children?.data ?? [post];
      return [
        {
          id: post.id,
          caption: post.caption?.slice(0, 3000) ?? "",
          kind:
            post.media_type === "CAROUSEL_ALBUM"
              ? "album"
              : post.media_type === "VIDEO"
                ? "video"
                : post.media_type === "IMAGE"
                  ? "image"
                  : "unknown",
          poster: safeMetaCreativeMedia(
            post.thumbnail_url ?? (post.media_type !== "VIDEO" ? post.media_url : undefined),
          ),
          media: pieces.slice(0, 20).flatMap<MetaPublication["media"][number]>((piece) => {
            const url = safeMetaCreativeMedia(piece.media_url);
            return url ? [{ url, type: piece.media_type === "VIDEO" ? "video" : "image" }] : [];
          }),
          permalink: safePublicationPermalink(post.permalink, source),
        },
      ];
    }
    const post = raw as PagePost;
    if (!post.id?.startsWith(pageId + "_") || !/^\d+_\d+$/.test(post.id)) return [];
    const attachment = post.attachments?.data?.[0];
    const pieces = attachment?.subattachments?.data ?? post.attachments?.data ?? [];
    return [
      {
        id: post.id,
        caption: post.message?.slice(0, 3000) ?? "",
        kind: attachment?.subattachments?.data
          ? "album"
          : attachment?.media_type === "video"
            ? "video"
            : post.full_picture
              ? "image"
              : "unknown",
        poster: safeMetaCreativeMedia(post.full_picture),
        media: pieces.slice(0, 20).flatMap<MetaPublication["media"][number]>((piece) => {
          const video = safeMetaCreativeMedia(piece.media?.source);
          const image = safeMetaCreativeMedia(piece.media?.image?.src);
          if (piece.media_type === "video" && video)
            return [{ type: "video" as const, url: video }];
          return image ? [{ type: "image" as const, url: image }] : [];
        }),
        permalink: safePublicationPermalink(post.permalink_url, source),
      },
    ];
  });
  const next = page.paging?.next ? page.paging.cursors?.after : undefined;
  if (page.paging?.next && (!next || next === after || !/^[\w=+/-]{1,1200}$/.test(next)))
    throw new AdProviderError("partial_data", "Paginação de publicações indisponível.");
  return { entries, next: next ?? null };
}

export async function findMetaPublication(
  token: string,
  pageId: string,
  source: SocialSource,
  matches: (row: MetaPublication) => boolean,
  instagramId?: string,
) {
  let after: string | undefined;
  const seen = new Set<string>();
  for (let index = 0; index < META_PUBLICATION_PAGE_LIMIT; index++) {
    const page = await listMetaPublications(token, pageId, source, instagramId, after);
    const found = page.entries.find(matches);
    if (found) return found;
    if (!page.next || seen.has(page.next)) break;
    seen.add(page.next);
    after = page.next;
  }
  return null;
}
