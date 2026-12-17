import type { PublicProperty, PublicMedia } from "./contract";
import { getSiteBrand, type SiteBrand } from "./brand";
import { formatArea } from "@/lib/imoveis/area-unit";
export { SITE_BASE, sitePath, propertyPath } from "./site-path";
export const mediaPath = (
  m: PublicMedia,
  size: "thumb" | "card" | "full" = "card",
  brand: SiteBrand = "cordial",
) =>
  `${getSiteBrand(brand).apiBase}/media/${m.id}/${m.version}/${size}${m.enhancement ? `?enhancement=${m.enhancement}` : ""}`;
export const money = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
export function priceLabel(p: Pick<PublicProperty, "price" | "priceMode" | "operation">) {
  return p.priceMode === "consulte"
    ? "Valor sob consulta"
    : p.price == null
      ? "Valor não informado"
      : `${money(p.price)}${p.operation === "aluguel" ? " / mês" : ""}`;
}
export const locationLabel = (p: Pick<PublicProperty, "district" | "city" | "state">) =>
  [p.district, [p.city, p.state].filter(Boolean).join(" / ")].filter(Boolean).join(" · ");
export const areaLabels = {
  util: "Área útil",
  total: "Área total",
  construida: "Área construída",
  terreno: "Área do terreno",
};
/** The first positive public measurement always travels with its basis. */
export function displayArea(p: Pick<PublicProperty, "areas"> & Partial<Pick<PublicProperty, "areaUnits">>) {
  const key = (["construida", "util", "terreno", "total"] as const).find(
    (k) => (p.areas[k] ?? 0) > 0,
  );
  if (!key) return null;
  return {
    label: areaLabels[key],
    value: p.areas[key]!,
    text: areaLabel(p.areas[key]!, p.areaUnits?.[key]),
  };
}
/** Área pública (sempre em m²) na unidade de exibição: "1.400 m²" ou "2,5 ha". */
export const areaLabel = (n: number, unit?: string | null) => formatArea(n, unit) ?? "";
