import type { SiteFacets } from "./contract";
import { foldSearchText } from "./search-state";

/** Build once per confirmed inventory/order. Do not merge equally named districts across cities. */
export function districtIndex(districts: SiteFacets["districts"], order: string) {
  const entries = districts
    .filter((district) => district.count > 0)
    .sort((a, b) =>
      order === "quantidade"
        ? b.count - a.count || a.value.localeCompare(b.value, "pt-BR")
        : a.value.localeCompare(b.value, "pt-BR") || a.city.localeCompare(b.city, "pt-BR"),
    )
    .map((district) => ({ district, text: foldSearchText(`${district.value} ${district.city}`) }));
  return (text: string) => {
    const normalized = foldSearchText(text);
    return entries.filter((item) => item.text.includes(normalized)).map((item) => item.district);
  };
}
