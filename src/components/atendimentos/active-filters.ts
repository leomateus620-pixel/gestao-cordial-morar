import type { AtendimentoFilters as AtendimentoFiltersState } from "@/hooks/useAttendances";
import {
  atendimentoFinalidadeLabel,
  atendimentoFonteProspeccaoLabel,
  atendimentoOrigemLabel,
  atendimentoPrioridadeLabel,
  atendimentoStatusLabel,
  atendimentoTipoImovelLabel,
} from "@/types/atendimento";

export const periodOptions = [
  { value: "todos", label: "Todo período" },
  { value: "hoje", label: "Hoje" },
  { value: "sete_dias", label: "Últimos 7 dias" },
  { value: "mes", label: "Este mês" },
  { value: "personalizado", label: "Personalizado" },
] as const;

export function countActiveAtendimentoFilters(filters: AtendimentoFiltersState) {
  return [
    filters.status,
    filters.finalidade,
    filters.tipoImovel,
    filters.origem,
    filters.fonteProspeccao,
    filters.corretor,
    filters.prioridade,
    filters.periodo,
  ].filter((value) => value !== "todos").length;
}

export type ActiveFilterChip = {
  key: keyof AtendimentoFiltersState;
  label: string;
};

export function getActiveAtendimentoFilterChips(
  filters: AtendimentoFiltersState,
  brokerOptions: Array<{ id: string; nome: string }> = [],
): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];
  if (filters.status !== "todos") {
    chips.push({ key: "status", label: `Status: ${atendimentoStatusLabel(filters.status)}` });
  }
  if (filters.finalidade !== "todos") {
    chips.push({
      key: "finalidade",
      label: `Finalidade: ${atendimentoFinalidadeLabel(filters.finalidade)}`,
    });
  }
  if (filters.tipoImovel !== "todos") {
    chips.push({
      key: "tipoImovel",
      label: `Imóvel: ${atendimentoTipoImovelLabel(filters.tipoImovel)}`,
    });
  }
  if (filters.origem !== "todos") {
    chips.push({ key: "origem", label: `Origem: ${atendimentoOrigemLabel(filters.origem)}` });
  }
  if (filters.fonteProspeccao !== "todos") {
    const label =
      filters.fonteProspeccao === "nao_informado"
        ? "Não informado"
        : atendimentoFonteProspeccaoLabel(filters.fonteProspeccao);
    chips.push({ key: "fonteProspeccao", label: `Prospecção: ${label}` });
  }
  if (filters.corretor !== "todos") {
    const brokerName =
      brokerOptions.find((b) => b.id === filters.corretor)?.nome ?? "Corretor selecionado";
    chips.push({ key: "corretor", label: `Corretor: ${brokerName}` });
  }
  if (filters.prioridade !== "todos") {
    chips.push({
      key: "prioridade",
      label: `Prioridade: ${atendimentoPrioridadeLabel(filters.prioridade)}`,
    });
  }
  if (filters.periodo !== "todos") {
    const periodLabel =
      periodOptions.find((p) => p.value === filters.periodo)?.label ?? filters.periodo;
    const range = filters.periodoPersonalizado;
    const dateLabel = (date: string) => date.split("-").reverse().join("/");
    chips.push({
      key: "periodo",
      label:
        filters.periodo === "personalizado" && range
          ? `${dateLabel(range.start)} a ${dateLabel(range.end)}`
          : `Período: ${periodLabel}`,
    });
  }
  return chips;
}
