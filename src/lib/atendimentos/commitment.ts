import { addDaysToKey, saoPauloKeyOf } from "@/lib/dates";
import { isAtendimentoOverdue } from "@/services/atendimentos";
import {
  ACTIVE_PIPELINE_STAGES,
  atendimentoFinalidadeLabel,
  atendimentoProximoPassoLabel,
  atendimentoStatusLabel,
  atendimentoTipoImovelLabel,
  type Atendimento,
  type AtendimentoVisita,
  type PipelineStage,
} from "@/types/atendimento";

const SAO_PAULO_TZ = "America/Sao_Paulo";
const MONTHS_SHORT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

export type CommitmentUrgency = "overdue" | "today" | "upcoming" | "undated" | "missing";

export type AttendanceNextCommitment = {
  urgency: CommitmentUrgency;
  primaryText: string;
  stepLabel: string | null;
  deadlineLabel: string | null;
  overdueLabel: string | null;
  isoDate: string | null;
  needsAction: boolean;
};

export type AttendanceVisitLinkState =
  | { state: "linked"; label: "Visita confirmada"; visit: AtendimentoVisita }
  | { state: "unlinked"; label: "Visita sem compromisso vinculado" }
  | { state: "unknown"; label: "Vínculo com a Agenda indisponível" };

function parseValidDate(value?: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

const saoPauloTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: SAO_PAULO_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function saoPauloTimeParts(date: Date) {
  const parts = saoPauloTimeFormatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: get("hour").padStart(2, "0"),
    minute: get("minute").padStart(2, "0"),
  };
}

function formatHourCompact(hour: string, minute: string) {
  const cleanHour = hour === "24" ? "00" : hour;
  return minute === "00" ? `${cleanHour}h` : `${cleanHour}h${minute}`;
}

/**
 * Formats a timestamp in America/Sao_Paulo for quick broker scanning:
 * "Hoje, 15h", "Amanhã, 10h30", "Ontem, 14h", "05 dez, 15h", "05 dez 2027, 15h".
 */
export function formatRelativeSaoPauloDateTime(
  value: string,
  now = new Date(),
  options: { lowercaseDay?: boolean } = {},
): string | null {
  const date = parseValidDate(value);
  if (!date) return null;
  const targetKey = saoPauloKeyOf(date);
  const todayKey = saoPauloKeyOf(now);
  const tomorrowKey = addDaysToKey(todayKey, 1);
  const yesterdayKey = addDaysToKey(todayKey, -1);
  const parts = saoPauloTimeParts(date);
  const nowParts = saoPauloTimeParts(now);
  const timeStr = formatHourCompact(parts.hour, parts.minute);

  if (targetKey === todayKey) {
    return `${options.lowercaseDay ? "hoje" : "Hoje"}, ${timeStr}`;
  }
  if (targetKey === tomorrowKey) {
    return `${options.lowercaseDay ? "amanhã" : "Amanhã"}, ${timeStr}`;
  }
  if (targetKey === yesterdayKey) {
    return `${options.lowercaseDay ? "ontem" : "Ontem"}, ${timeStr}`;
  }
  const monthLabel = MONTHS_SHORT[Math.max(0, parts.month - 1)] ?? "";
  const dayStr = String(parts.day).padStart(2, "0");
  if (parts.year !== nowParts.year) {
    return `${dayStr} ${monthLabel} ${parts.year}, ${timeStr}`;
  }
  return `${dayStr} ${monthLabel}, ${timeStr}`;
}

export function formatAttendanceNextCommitment(
  atendimento: Atendimento,
  now = new Date(),
): AttendanceNextCommitment {
  const stepLabel = atendimento.proximoPasso
    ? atendimentoProximoPassoLabel(atendimento.proximoPasso)
    : null;
  const returnDate = parseValidDate(atendimento.proximoRetorno);
  const overdue = isAtendimentoOverdue(atendimento, now);

  if (!stepLabel && !returnDate) {
    return {
      urgency: "missing",
      primaryText: "Próxima ação a definir",
      stepLabel: null,
      deadlineLabel: null,
      overdueLabel: null,
      isoDate: null,
      needsAction: true,
    };
  }

  if (stepLabel && !returnDate) {
    return {
      urgency: "undated",
      primaryText: `${stepLabel} · Sem data`,
      stepLabel,
      deadlineLabel: "Sem data",
      overdueLabel: null,
      isoDate: null,
      needsAction: false,
    };
  }

  // Valid returnDate is guaranteed here
  const isoDate = returnDate!.toISOString();
  const targetKey = saoPauloKeyOf(returnDate!);
  const todayKey = saoPauloKeyOf(now);
  const isToday = targetKey === todayKey;

  if (!stepLabel) {
    const relLower = formatRelativeSaoPauloDateTime(isoDate, now, { lowercaseDay: true })!;
    const relUpper = formatRelativeSaoPauloDateTime(isoDate, now)!;
    return {
      urgency: overdue ? "overdue" : isToday ? "today" : "upcoming",
      primaryText: overdue ? `Retorno atrasado · ${relUpper}` : `Retorno ${relLower}`,
      stepLabel: null,
      deadlineLabel: relUpper,
      overdueLabel: overdue ? "Atrasado" : null,
      isoDate,
      needsAction: false,
    };
  }

  const deadlineLabel = formatRelativeSaoPauloDateTime(isoDate, now)!;
  return {
    urgency: overdue ? "overdue" : isToday ? "today" : "upcoming",
    primaryText: `${stepLabel} · ${deadlineLabel}`,
    stepLabel,
    deadlineLabel,
    overdueLabel: overdue ? "Atrasado" : null,
    isoDate,
    needsAction: false,
  };
}

export function getAttendanceVisitState(atendimento: Atendimento): AttendanceVisitLinkState {
  if (atendimento.visita) {
    return { state: "linked", label: "Visita confirmada", visit: atendimento.visita };
  }
  if (atendimento.visita === null) {
    return { state: "unlinked", label: "Visita sem compromisso vinculado" };
  }
  return { state: "unknown", label: "Vínculo com a Agenda indisponível" };
}

export function shouldShowVisitStatus(atendimento: Atendimento): boolean {
  return (
    atendimento.pipelineStage === "visita" ||
    atendimento.status === "visita_agendada" ||
    Boolean(atendimento.visita)
  );
}

/**
 * Avoids contradicting real Agenda linkage with legacy `visita_agendada` commercial status.
 */
export function formatEffectiveAttendanceStatus(atendimento: Atendimento): string {
  if (atendimento.visita) return "Visita confirmada";
  if (atendimento.status === "visita_agendada") {
    if (atendimento.visita === null) return "Visita sem compromisso vinculado";
    return "Visita (vínculo indisponível)";
  }
  return atendimentoStatusLabel(atendimento.status);
}

export function formatAttendanceInterestSummary(atendimento: Atendimento): string {
  const finalidade = atendimentoFinalidadeLabel(atendimento.finalidade);
  const tipo = atendimentoTipoImovelLabel(atendimento.tipoImovel);
  const bedrooms =
    atendimento.dormitorios && atendimento.dormitorios !== "nao_aplica"
      ? ` de ${atendimento.dormitorios} dormitório${atendimento.dormitorios === "1" ? "" : "s"}`
      : "";
  const propertyPart = `${tipo}${bedrooms}`;
  const region = atendimento.bairroInteresse?.trim();
  return [finalidade, propertyPart, region].filter(Boolean).join(" · ");
}

export type PortfolioComposition = {
  total: number;
  active: number;
  perdido: number;
  emEspera: number;
  arquivado: number;
  overdue: number;
  missingAction: number;
  compra: number;
  aluguel: number;
  leadsMes: number;
  ticketMedio: number;
  budgetCount: number;
  byStage: Record<PipelineStage, number>;
};

export function computePortfolioComposition(
  items: readonly Atendimento[],
  now = new Date(),
): PortfolioComposition {
  const byStage: Record<PipelineStage, number> = {
    primeiro_contato: 0,
    apresentando_solucao: 0,
    visita: 0,
    proposta: 0,
    fechamento: 0,
    perdido: 0,
    em_espera: 0,
    arquivado: 0,
  };
  let active = 0;
  let overdue = 0;
  let missingAction = 0;
  let compra = 0;
  let aluguel = 0;
  let leadsMes = 0;
  let budgetSum = 0;
  let budgetCount = 0;

  const activeSet = new Set<PipelineStage>(ACTIVE_PIPELINE_STAGES);
  const currentMonthKey = saoPauloKeyOf(now).slice(0, 7);

  for (const item of items) {
    byStage[item.pipelineStage] = (byStage[item.pipelineStage] ?? 0) + 1;
    if (activeSet.has(item.pipelineStage)) {
      active += 1;
      if (!item.proximoPasso && !parseValidDate(item.proximoRetorno)) {
        missingAction += 1;
      }
    }
    if (isAtendimentoOverdue(item, now)) overdue += 1;
    if (item.finalidade === "compra" || item.finalidade === "ambos") compra += 1;
    if (item.finalidade === "aluguel" || item.finalidade === "ambos") aluguel += 1;

    const createdDate = parseValidDate(item.criadoEm);
    if (createdDate && saoPauloKeyOf(createdDate).slice(0, 7) === currentMonthKey) {
      leadsMes += 1;
    }

    const budget =
      item.orcamentoMin && item.orcamentoMax
        ? (item.orcamentoMin + item.orcamentoMax) / 2
        : (item.orcamentoMax ?? item.orcamentoMin);
    if (typeof budget === "number" && Number.isFinite(budget) && budget > 0) {
      budgetSum += budget;
      budgetCount += 1;
    }
  }

  return {
    total: items.length,
    active,
    perdido: byStage.perdido,
    emEspera: byStage.em_espera,
    arquivado: byStage.arquivado,
    overdue,
    missingAction,
    compra,
    aluguel,
    leadsMes,
    ticketMedio: budgetCount > 0 ? budgetSum / budgetCount : 0,
    budgetCount,
    byStage,
  };
}
