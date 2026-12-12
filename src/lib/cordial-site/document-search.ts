// Submit the same public URL as the router in one request, including strings
// that would otherwise be parsed as JSON. SSR still accepts a plain browser GET.
export function normalizeHomeFields(data: FormData, defaults: Record<string, string | number>) {
  const region = String(data.get("regiao") ?? "").split("|");
  data.delete("regiao");
  if (region.length === 2) {
    data.set("cidade", region[0]);
    data.set("bairro", region[1]);
  }
  for (const [key, raw] of Array.from(data)) {
    const value = String(raw).trim();
    if (!value) {
      data.delete(key);
      continue;
    }
    if (key === "precoMax") data.set(key, String(Number(value)));
    else {
      try {
        JSON.parse(value);
        data.set(key, JSON.stringify(value));
      } catch {
        data.set(key, value);
      }
    }
  }
  for (const [key, value] of Object.entries(defaults))
    if (!data.has(key)) data.set(key, String(value));
}
