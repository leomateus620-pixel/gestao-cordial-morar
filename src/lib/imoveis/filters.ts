import { normalizePropertyCode } from "./code-search";
import type { CatalogSituacao } from "./situacao";
import type { ImoveisSort, ListImoveisInput } from "./imoveis.functions";

export type CatalogFilters = {
  q: string;
  /** Código exato (Cordial/Morar), já normalizado; "" quando inativo. */
  codigo: string;
  carteira: "todas" | "cordial" | "morar" | "ambas";
  operacao: "todos" | "venda" | "aluguel";
  tipo: string;
  cidade: string;
  bairro: string;
  valorMin: number | null;
  valorMax: number | null;
  dormitoriosMin: number | null;
  suitesMin: number | null;
  banheirosMin: number | null;
  vagasMin: number | null;
  areaMin: number | null;
  areaMax: number | null;
  status: string;
  /** Situação no catálogo; "todos" (padrão) mostra disponíveis, desativados e arquivados. */
  situacao: CatalogSituacao;
  sort: ImoveisSort;
  page: number;
};

export const DEFAULT_FILTERS: CatalogFilters = {
  q: "",
  codigo: "",
  carteira: "todas",
  operacao: "todos",
  tipo: "",
  cidade: "",
  bairro: "",
  valorMin: null,
  valorMax: null,
  dormitoriosMin: null,
  suitesMin: null,
  banheirosMin: null,
  vagasMin: null,
  areaMin: null,
  areaMax: null,
  status: "",
  situacao: "todos",
  sort: "recentes",
  page: 0,
};

const SORTS: ImoveisSort[] = ["recentes", "codigo", "preco_asc", "preco_desc", "area_desc"];

function text(value: unknown): string {
  return typeof value === "string" ? value.slice(0, 120) : "";
}

function number(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

const SITUACOES = ["todos", "disponiveis", "desativados", "arquivados"] as const;

/** `situacao` da URL; links antigos com `arquivados` continuam abrindo a mesma lista. */
function parseSituacao(search: Record<string, unknown>): CatalogSituacao {
  if (SITUACOES.includes(search["situacao"] as CatalogSituacao))
    return search["situacao"] as CatalogSituacao;
  if (search["arquivados"] === "somente") return "arquivados";
  if (search["arquivados"] === "ocultar") return "disponiveis";
  return "todos";
}

/** Lê os filtros da URL, sempre devolvendo valores seguros. */
export function parseCatalogSearch(search: Record<string, unknown>): CatalogFilters {
  const page = number(search["page"]);
  return {
    q: text(search["q"]),
    codigo:
      normalizePropertyCode(
        typeof search["codigo"] === "number" ? String(search["codigo"]) : search["codigo"],
      ) ?? "",
    carteira: oneOf(search["carteira"], ["todas", "cordial", "morar", "ambas"] as const, "todas"),
    operacao: oneOf(search["operacao"], ["todos", "venda", "aluguel"] as const, "todos"),
    tipo: text(search["tipo"]),
    cidade: text(search["cidade"]),
    bairro: text(search["bairro"]),
    valorMin: number(search["valorMin"]),
    valorMax: number(search["valorMax"]),
    dormitoriosMin: number(search["dormitoriosMin"]),
    suitesMin: number(search["suitesMin"]),
    banheirosMin: number(search["banheirosMin"]),
    vagasMin: number(search["vagasMin"]),
    areaMin: number(search["areaMin"]),
    areaMax: number(search["areaMax"]),
    status: text(search["status"]),
    situacao: parseSituacao(search),
    sort: oneOf(search["sort"], SORTS, "recentes"),
    page: page === null ? 0 : Math.min(9999, Math.floor(page)),
  };
}

/** Mantém a URL curta: só o que difere do padrão vai para os parâmetros. */
export function serializeCatalogSearch(filters: CatalogFilters): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(DEFAULT_FILTERS) as Array<keyof CatalogFilters>) {
    const value = filters[key];
    if (value === null || value === "" || value === DEFAULT_FILTERS[key]) continue;
    out[key] = value;
  }
  return out;
}

export function patchCatalogSearch(
  previous: Record<string, unknown>,
  patch: Partial<CatalogFilters>,
): Record<string, unknown> {
  const filters = parseCatalogSearch(previous);
  const next = { ...filters, ...patch };
  if (next.carteira !== filters.carteira) next.page = 0;
  return serializeCatalogSearch(next);
}

export function toListInput(filters: CatalogFilters, pageSize: number): ListImoveisInput {
  return {
    carteira: filters.carteira,
    operacao: filters.operacao,
    tipo: filters.tipo || null,
    cidade: filters.cidade || null,
    bairro: filters.bairro || null,
    search: filters.q.trim() || null,
    codigo: filters.codigo || null,
    valorMin: filters.valorMin,
    valorMax: filters.valorMax,
    dormitoriosMin: filters.dormitoriosMin,
    suitesMin: filters.suitesMin,
    banheirosMin: filters.banheirosMin,
    vagasMin: filters.vagasMin,
    areaMin: filters.areaMin,
    areaMax: filters.areaMax,
    statusPublicacao: filters.status || null,
    situacao: filters.situacao,
    sort: filters.sort,
    page: filters.page,
    pageSize,
  };
}

export const OPERACAO_OPTIONS: Array<{ value: CatalogFilters["operacao"]; label: string }> = [
  { value: "todos", label: "Venda e aluguel" },
  { value: "venda", label: "Venda" },
  { value: "aluguel", label: "Aluguel" },
];

export const SORT_OPTIONS: Array<{ value: ImoveisSort; label: string }> = [
  { value: "recentes", label: "Mais recentes" },
  { value: "codigo", label: "Código" },
  { value: "preco_asc", label: "Menor preço" },
  { value: "preco_desc", label: "Maior preço" },
  { value: "area_desc", label: "Maior área" },
];

export const SITUACAO_OPTIONS: Array<{ value: CatalogSituacao; label: string }> = [
  { value: "todos", label: "Todos" },
  { value: "disponiveis", label: "Disponíveis" },
  { value: "desativados", label: "Desativados" },
  { value: "arquivados", label: "Arquivados" },
];

export function situacaoFilterLabel(value: CatalogSituacao): string {
  return SITUACAO_OPTIONS.find((option) => option.value === value)?.label ?? "Todos";
}

export const STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "Qualquer status" },
  { value: "published", label: "Publicado" },
  { value: "draft", label: "Rascunho" },
  { value: "withdrawn", label: "Retirado" },
];

// Links salvos antes da troca para os sites próprios ainda podem trazer estes valores.
const legacyStatusLabels = new Map([
  ["pending", "Pendente"],
  ["error", "Com erro"],
  ["out_of_sync", "Divergente"],
  ["conflict", "Conflito de código"],
]);

export const PRICE_PRESETS: Array<{ label: string; min: number | null; max: number | null }> = [
  { label: "Até R$ 200 mil", min: null, max: 200_000 },
  { label: "R$ 200 – 350 mil", min: 200_000, max: 350_000 },
  { label: "R$ 350 – 500 mil", min: 350_000, max: 500_000 },
  { label: "R$ 500 – 600 mil", min: 500_000, max: 600_000 },
  { label: "R$ 600 – 800 mil", min: 600_000, max: 800_000 },
  { label: "R$ 800 mil – 1 mi", min: 800_000, max: 1_000_000 },
  { label: "Acima de R$ 1 mi", min: 1_000_000, max: null },
];

/** Valores em reais de forma curta, para caber em chips: 350 mil, 1,2 mi. */
export function shortBRL(value: number): string {
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `R$ ${m.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  }
  if (value >= 1_000) {
    const k = value / 1_000;
    return `R$ ${k.toLocaleString("pt-BR", { maximumFractionDigits: k % 1 === 0 ? 0 : 1 })} mil`;
  }
  return `R$ ${value.toLocaleString("pt-BR")}`;
}

/** Rótulo curto da faixa de valor selecionada (ou null sem faixa). */
export function priceRangeLabel(valorMin: number | null, valorMax: number | null): string | null {
  if (valorMin === null && valorMax === null) return null;
  if (valorMin !== null && valorMax !== null)
    return `${shortBRL(valorMin)} – ${shortBRL(valorMax)}`;
  if (valorMin !== null) return `A partir de ${shortBRL(valorMin)}`;
  return `Até ${shortBRL(valorMax as number)}`;
}

export function statusLabel(value: string): string {
  return STATUS_OPTIONS.find((option) => option.value === value)?.label ?? legacyStatusLabels.get(value) ?? value;
}

/** Quantos filtros (além da busca, carteira, ordenação e página) estão ativos. */
export function countActiveFilters(filters: CatalogFilters): number {
  const keys: Array<keyof CatalogFilters> = [
    "codigo",
    "operacao",
    "tipo",
    "cidade",
    "bairro",
    "valorMin",
    "valorMax",
    "dormitoriosMin",
    "suitesMin",
    "banheirosMin",
    "vagasMin",
    "areaMin",
    "areaMax",
    "status",
    "situacao",
  ];
  return keys.filter((key) => {
    const value = filters[key];
    return value !== null && value !== "" && value !== DEFAULT_FILTERS[key];
  }).length;
}

export type ActiveChip = { key: keyof CatalogFilters; label: string };

export function activeChips(filters: CatalogFilters): ActiveChip[] {
  const chips: ActiveChip[] = [];
  const push = (key: keyof CatalogFilters, label: string) => chips.push({ key, label });
  if (filters.codigo) push("codigo", `Código ${filters.codigo}`);
  if (filters.situacao !== "todos")
    push("situacao", `Situação: ${situacaoFilterLabel(filters.situacao)}`);
  if (filters.carteira !== "todas")
    push(
      "carteira",
      filters.carteira === "ambas"
        ? "Cordial + Morar"
        : filters.carteira === "cordial"
          ? "Cordial"
          : "Morar",
    );
  if (filters.operacao !== "todos")
    push("operacao", filters.operacao === "venda" ? "Venda" : "Aluguel");
  if (filters.tipo) push("tipo", filters.tipo);
  if (filters.cidade) push("cidade", filters.cidade);
  if (filters.bairro) push("bairro", filters.bairro);
  if (filters.status) push("status", `Status: ${statusLabel(filters.status)}`);
  if (filters.valorMin !== null) push("valorMin", `A partir de ${shortBRL(filters.valorMin)}`);
  if (filters.valorMax !== null) push("valorMax", `Até ${shortBRL(filters.valorMax)}`);
  if (filters.dormitoriosMin !== null) push("dormitoriosMin", `${filters.dormitoriosMin}+ dorm.`);
  if (filters.suitesMin !== null) push("suitesMin", `${filters.suitesMin}+ suítes`);
  if (filters.banheirosMin !== null) push("banheirosMin", `${filters.banheirosMin}+ banheiros`);
  if (filters.vagasMin !== null) push("vagasMin", `${filters.vagasMin}+ vagas`);
  if (filters.areaMin !== null) push("areaMin", `Área ≥ ${filters.areaMin} m²`);
  if (filters.areaMax !== null) push("areaMax", `Área ≤ ${filters.areaMax} m²`);
  return chips;
}

export function countActiveAdvanced(filters: CatalogFilters): number {
  const keys: Array<keyof CatalogFilters> = [
    "bairro",
    "dormitoriosMin",
    "suitesMin",
    "banheirosMin",
    "vagasMin",
    "areaMin",
    "areaMax",
    "status",
  ];
  return keys.filter((key) => {
    const value = filters[key];
    return value !== null && value !== "" && value !== DEFAULT_FILTERS[key];
  }).length;
}
