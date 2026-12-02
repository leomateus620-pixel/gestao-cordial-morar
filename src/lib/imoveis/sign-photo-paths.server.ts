import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export async function signPhotoPaths(
  client: SupabaseClient<Database>,
  paths: string[],
  ttl: number,
) {
  const unique = [...new Set(paths.filter(Boolean))];
  const map = new Map<string, string>();
  if (!unique.length) return map;
  const { data } = await client.storage.from("property-images").createSignedUrls(unique, ttl);
  for (const item of data ?? [])
    if (item.path && item.signedUrl) map.set(item.path, item.signedUrl);
  return map;
}
