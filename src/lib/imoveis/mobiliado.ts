/**
 * Conversor único do campo `properties.mobiliado` (coluna texto).
 * 'true' | 'semi' | 'false' | vazio. As views dos sites só tratam sim/não:
 * semi mobiliado nunca vira "Mobiliado" no site nem no filtro.
 */
export type Mobilia = boolean | "semi" | null;

export function parseMobiliado(value: unknown): Mobilia {
  if (typeof value === "boolean") return value;
  if (typeof value !== "string") return null;
  const t = value.trim().toLowerCase();
  if (t === "true" || t === "sim") return true;
  if (t === "false" || t === "nao" || t === "não") return false;
  if (/^semi/.test(t)) return "semi";
  return null;
}

/** Gravação estável: 'true' | 'semi' | 'false' | null. */
export function serializeMobiliado(value: unknown): "true" | "semi" | "false" | null {
  const parsed = parseMobiliado(value);
  return parsed === null ? null : parsed === "semi" ? "semi" : parsed ? "true" : "false";
}

/** Rótulo da ficha: «Sim» só quando mobiliado; semi tem rótulo próprio. */
export function mobiliadoLabel(value: unknown): "Sim" | "Semi mobiliado" | null {
  const parsed = parseMobiliado(value);
  return parsed === true ? "Sim" : parsed === "semi" ? "Semi mobiliado" : null;
}
