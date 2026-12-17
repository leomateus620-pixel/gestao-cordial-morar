/**
 * Regra única de área: o valor gravado fica sempre em m²; a unidade (m2 ou ha)
 * serve só para digitar e exibir. Unidade vazia ou desconhecida conta como m².
 */
export const AREA_UNITS = ["m2", "ha"] as const;
export type AreaUnit = (typeof AREA_UNITS)[number];
export const HECTARE_M2 = 10_000;
export const areaUnitLabels: Record<AreaUnit, string> = { m2: "m²", ha: "ha" };

const round = (n: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round((n + Number.EPSILON) * f) / f;
};
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Leitura tolerante (exibição): só "ha"/"hectare(s)" vira ha. */
export function normalizeAreaUnit(unit: unknown): AreaUnit {
  const u = typeof unit === "string" ? unit.trim().toLowerCase() : "";
  return u === "ha" || u === "hectare" || u === "hectares" ? "ha" : "m2";
}

/** Leitura estrita (gravação): vazio → null; fora de m2/ha é recusado. */
export function parseAreaUnit(unit: unknown): AreaUnit | null {
  if (unit === null || unit === undefined || unit === "") return null;
  if (unit === "m2" || unit === "ha") return unit;
  throw new Error("Unidade de área inválida. Use m² ou ha.");
}

/** Valor digitado na unidade escolhida → m² gravado. */
export function areaToM2(value: number | null | undefined, unit: unknown): number | null {
  if (!finite(value)) return null;
  return round(normalizeAreaUnit(unit) === "ha" ? value * HECTARE_M2 : value, 2);
}

/** m² gravado → valor mostrado no campo, na unidade escolhida. */
export function areaFromM2(valueM2: number | null | undefined, unit: unknown): number | null {
  if (!finite(valueM2)) return null;
  return normalizeAreaUnit(unit) === "ha" ? round(valueM2 / HECTARE_M2, 6) : valueM2;
}

/** "1.400 m²" ou "2,5 ha" a partir do valor em m². */
export function formatArea(valueM2: number | null | undefined, unit?: unknown): string | null {
  if (!finite(valueM2)) return null;
  const ha = normalizeAreaUnit(unit) === "ha";
  const shown = ha ? valueM2 / HECTARE_M2 : valueM2;
  return `${shown.toLocaleString("pt-BR", { maximumFractionDigits: ha ? 4 : 2 })} ${ha ? "ha" : "m²"}`;
}

export type MainAreaSource = {
  util?: number | null;
  total?: number | null;
  construida?: number | null;
  terreno?: number | null;
  utilUnit?: unknown;
  totalUnit?: unknown;
  construidaUnit?: unknown;
  terrenoUnit?: unknown;
};

/**
 * Área principal na mesma ordem da importação (privativa/útil, total,
 * construída, terreno), com a unidade e o "Tipo de área" correspondentes.
 */
export function pickMainArea(a: MainAreaSource): { value: number; unit: AreaUnit; tipo: string } | null {
  const order = [
    ["util", "Útil"],
    ["total", "Total"],
    ["construida", "Construída"],
    ["terreno", "Terreno"],
  ] as const;
  for (const [key, tipo] of order) {
    const value = a[key];
    if (finite(value)) return { value, unit: normalizeAreaUnit(a[`${key}Unit`]), tipo };
  }
  return null;
}
