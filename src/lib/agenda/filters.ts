import {
  agendaTipoOptions,
  agendaStatusOptions,
  agendaPrioridadeOptions,
  isPhotoAgendaTipo,
  type AgendaImobiliaria,
  type AgendaTipo,
  type AgendaPrioridade,
  type AgendaStatus,
} from "@/types/agenda";

export type AgendaPeriod = "hoje" | "sete_dias" | "mes" | "todos" | "personalizado";

export type AgendaFilters = {
  periodo: AgendaPeriod;
  tipo: "todos" | AgendaTipo;
  status: "todos" | "abertos" | AgendaStatus;
  corretorContexto: "todos" | string;
  responsavel: "todos" | string;
  participante: "todos" | string;
  imobiliaria: "todas" | AgendaImobiliaria;
  prioridade: "todas" | AgendaPrioridade;
  cliente: "todos" | string;
  dataInicio: string;
  dataFim: string;
};

export const defaultAgendaFilters: AgendaFilters = {
  periodo: "todos",
  tipo: "todos",
  status: "todos",
  corretorContexto: "todos",
  responsavel: "todos",
  participante: "todos",
  imobiliaria: "todas",
  prioridade: "todas",
  cliente: "todos",
  dataInicio: "",
  dataFim: "",
};

/** True when any filter differs from the defaults (used to offer a "clear filters" action). */
export function hasActiveAgendaFilters(filters: AgendaFilters) {
  return (Object.keys(defaultAgendaFilters) as (keyof AgendaFilters)[]).some(
    (key) => filters[key] !== defaultAgendaFilters[key],
  );
}

type AgendaSearch = Partial<{
  id: string;
  corretorId: string;
  periodo: AgendaPeriod | "ultimos_30" | "trimestre" | "ano";
  imobiliaria: AgendaFilters["imobiliaria"];
  tipo: AgendaTipo;
  status: AgendaStatus | "abertos";
  prioridade: AgendaPrioridade;
  responsavel: string;
  participante: string;
  cliente: string;
  dataInicio: string;
  dataFim: string;
}>;
const periods = [
  "hoje",
  "sete_dias",
  "mes",
  "todos",
  "personalizado",
  "ultimos_30",
  "trimestre",
  "ano",
] as const;
function member<T extends string>(values: readonly T[], value: unknown) {
  return values.find((v) => v === value);
}
const identifier = (value: unknown) =>
  typeof value === "string" && value.length <= 100 && value.trim() ? value : undefined;
const date = (value: unknown) =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;

export function parseAgendaSearch(
  input: Partial<Record<keyof AgendaSearch, unknown>>,
): AgendaSearch {
  return {
    id: identifier(input.id),
    corretorId: identifier(input.corretorId),
    periodo: member(periods, input.periodo),
    imobiliaria: member(["todas", "cordial", "morar", "ambas"] as const, input.imobiliaria),
    tipo: member(
      agendaTipoOptions.map((o) => o.value),
      input.tipo,
    ),
    status:
      input.status === "abertos"
        ? "abertos"
        : member(
            agendaStatusOptions.map((o) => o.value),
            input.status,
          ),
    prioridade: member(
      agendaPrioridadeOptions.map((o) => o.value),
      input.prioridade,
    ),
    responsavel: identifier(input.responsavel),
    participante: identifier(input.participante),
    cliente: identifier(input.cliente),
    dataInicio: date(input.dataInicio),
    dataFim: date(input.dataFim),
  };
}
export function filtersFromSearch(
  search: AgendaSearch,
  agency: AgendaFilters["imobiliaria"],
): AgendaFilters {
  const { periodo } = search;
  const range =
    periodo === "trimestre" || periodo === "ano" || periodo === "ultimos_30"
      ? getAgendaPeriodFilters(periodo)
      : {
          periodo: periodo ?? "todos",
          dataInicio: search.dataInicio ?? "",
          dataFim: search.dataFim ?? "",
        };
  return {
    ...defaultAgendaFilters,
    ...range,
    corretorContexto: search.corretorId ?? "todos",
    imobiliaria: search.imobiliaria ?? agency,
    tipo: search.tipo ?? "todos",
    status: search.status ?? "todos",
    prioridade: search.prioridade ?? "todas",
    responsavel: search.responsavel ?? "todos",
    participante: search.participante ?? "todos",
    cliente: search.cliente ?? "todos",
  };
}
export function agendaSearch(filters: AgendaFilters, target?: "geral" | "fotos"): AgendaSearch {
  const tipo = filters.tipo === "todos" ? undefined : filters.tipo;
  return {
    imobiliaria: filters.imobiliaria,
    periodo: filters.periodo === "todos" ? undefined : filters.periodo,
    dataInicio: (filters.periodo === "personalizado" && filters.dataInicio) || undefined,
    dataFim: (filters.periodo === "personalizado" && filters.dataFim) || undefined,
    corretorId: filters.corretorContexto === "todos" ? undefined : filters.corretorContexto,
    tipo: tipo && (!target || isPhotoAgendaTipo(tipo) === (target === "fotos")) ? tipo : undefined,
    status: filters.status === "todos" ? undefined : filters.status,
    prioridade: filters.prioridade === "todas" ? undefined : filters.prioridade,
    responsavel: filters.responsavel === "todos" ? undefined : filters.responsavel,
    participante: filters.participante === "todos" ? undefined : filters.participante,
    cliente: filters.cliente === "todos" ? undefined : filters.cliente,
  };
}

function getAgendaPeriodFilters(
  period: "trimestre" | "ano" | "ultimos_30",
): Pick<AgendaFilters, "periodo" | "dataInicio" | "dataFim"> {
  const now = new Date();
  let start: Date;
  let end: Date;

  if (period === "ultimos_30") {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
    end = now;
  } else if (period === "trimestre") {
    const quarterStartMonth = Math.floor(now.getMonth() / 3) * 3;
    start = new Date(now.getFullYear(), quarterStartMonth, 1);
    end = new Date(now.getFullYear(), quarterStartMonth + 3, 0);
  } else {
    start = new Date(now.getFullYear(), 0, 1);
    end = new Date(now.getFullYear(), 11, 31);
  }

  return {
    periodo: "personalizado",
    dataInicio: formatDateInput(start),
    dataFim: formatDateInput(end),
  };
}

function formatDateInput(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
