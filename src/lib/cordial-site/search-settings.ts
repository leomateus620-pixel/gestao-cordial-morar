import { searchSchema, type SiteSearch, type SiteSettings } from "./contract";

type SearchCfg = Partial<Pick<SiteSettings, "searchDefaultOrder" | "searchTypes">> | undefined;

/** Na busca da página inicial, "recentes" (não escolhido) vira a ordenação padrão do painel. */
export function defaultOrder(current: SiteSearch["ordem"], compact: boolean, settings: SearchCfg) {
  return compact && current === "recentes" ? (settings?.searchDefaultOrder ?? "recentes") : current;
}

/** Tipos oferecidos por finalidade; lista vazia no painel = todos os tipos disponíveis. */
export function allowedTypes<T extends { value: string }>(
  types: readonly T[],
  finalidade: string | undefined,
  settings: SearchCfg,
): T[] {
  const allow =
    finalidade === "venda" || finalidade === "aluguel"
      ? settings?.searchTypes?.[finalidade]
      : undefined;
  if (!allow?.length) return [...types];
  const set = new Set(allow.map((t) => t.toLowerCase()));
  return types.filter((t) => set.has(t.value.toLowerCase()));
}

export const siteOrderLabels: Record<SiteSearch["ordem"], string> = {
  recentes: "Mais recentes",
  preco_asc: "Menor valor primeiro",
  preco_desc: "Maior valor primeiro",
  codigo_asc: "Código crescente",
  codigo_desc: "Código decrescente",
  area_desc: "Maior área",
};

export function requestedSiteSearch(input: Record<string, unknown>) {
  // Native GET fallback before hydration. Split the two official labels only once.
  const region = typeof input.regiao === "string" && input.regiao ? input.regiao.split("|") : null;
  // TanStack decodes an unquoted numeric code in a native URL as a number.
  // Keep string codes (including leading zeros) unchanged. Never round a code.
  const parsed = searchSchema.parse({
    ...input,
    ...(region?.length === 2 ? { cidade: region[0], bairro: region[1] } : {}),
    ...(typeof input.referencia === "number" &&
    Number.isSafeInteger(input.referencia) &&
    input.referencia >= 0
      ? { referencia: String(input.referencia) }
      : {}),
  });
  return {
    ...parsed,
    // TanStack otherwise carries this extra parameter into chip removal and pagination.
    ...(input.regiao !== undefined && { regiao: undefined }),
    ordem: input.ordem === undefined ? undefined : parsed.ordem,
  };
}

export function preferredSiteOrder(order: SiteSearch["ordem"] | undefined, settings: SearchCfg) {
  return order ?? settings?.searchDefaultOrder ?? "recentes";
}
