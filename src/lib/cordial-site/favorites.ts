import { getSiteBrand, type SiteBrand } from "./brand";
export const KEY = "cordial.site.favorites.v1";
export function readFavorites(brand: SiteBrand = "cordial"): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(getSiteBrand(brand).favoritesKey) ?? "[]");
    return Array.isArray(v)
      ? v.filter((x) => typeof x === "string" && /^[a-f0-9-]{36}$/.test(x)).slice(0, 100)
      : [];
  } catch {
    return [];
  }
}

export function toggleFavorite(brand: SiteBrand, id: string) {
  const old = readFavorites(brand);
  const next = old.includes(id) ? old.filter((x) => x !== id) : [...old, id].slice(-100);
  const config = getSiteBrand(brand);
  localStorage.setItem(config.favoritesKey, JSON.stringify(next));
  window.dispatchEvent(new Event(config.favoritesEvent));
  return next.includes(id);
}
