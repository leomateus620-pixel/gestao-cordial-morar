import { CalendarCheck2, CalendarOff, CalendarSearch, ExternalLink } from "lucide-react";
import { useAttendanceReadOnly } from "./attendance-read-only";
import { useSession } from "@/lib/auth-mock";
import { canAccessModule } from "@/lib/access-control";
import {
  formatRelativeSaoPauloDateTime,
  getAttendanceVisitState,
  shouldShowVisitStatus,
} from "@/lib/atendimentos/commitment";
import { formatExactDateTime } from "@/services/atendimentos";
import type { Atendimento, AtendimentoVisita } from "@/types/atendimento";
import { cn } from "@/lib/utils";

export function AttendanceVisitAgendaLink({
  visit,
  children,
}: {
  visit: AtendimentoVisita;
  children: React.ReactNode;
}) {
  const session = useSession();
  if (!canAccessModule(session, "agenda")) return null;
  const search = new URLSearchParams({ id: visit.id, imobiliaria: visit.imobiliaria });
  return (
    <a
      href={`/agenda?${search}`}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      className="inline-flex items-center gap-1 font-semibold text-[var(--att-primary)] underline underline-offset-2 hover:text-[var(--att-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)]"
    >
      {children}
      <span className="sr-only"> em nova aba</span>
      <ExternalLink aria-hidden="true" className="size-3 shrink-0" />
    </a>
  );
}

export function AtendimentoVisitStatus({
  atendimento,
  onSchedule,
  compact = false,
}: {
  atendimento: Atendimento;
  onSchedule?: () => void;
  compact?: boolean;
}) {
  const readOnly = useAttendanceReadOnly();
  if (!shouldShowVisitStatus(atendimento)) return null;

  const visitState = getAttendanceVisitState(atendimento);

  if (visitState.state === "linked") {
    const relative = formatRelativeSaoPauloDateTime(visitState.visit.inicio);
    return (
      <div
        data-visit-state="linked"
        className={cn(
          "flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-[#267d53]/25 bg-[#eaf6ef] text-[#175538] dark:border-[#5cc490]/30 dark:bg-[#267d53]/15 dark:text-[#b5ebd0]",
          compact ? "px-2 py-1 text-xs" : "px-3 py-2 text-xs",
        )}
      >
        <CalendarCheck2 aria-hidden="true" className="size-3.5 shrink-0" />
        <span className="font-semibold">{visitState.label}</span>
        <time
          dateTime={visitState.visit.inicio}
          title={formatExactDateTime(visitState.visit.inicio)}
          className="tabular-nums font-medium"
        >
          {compact && relative ? relative : formatExactDateTime(visitState.visit.inicio)}
        </time>
        <AttendanceVisitAgendaLink visit={visitState.visit}>
          {compact ? "Agenda" : "Ver compromisso"}
        </AttendanceVisitAgendaLink>
      </div>
    );
  }

  if (visitState.state === "unlinked") {
    return (
      <div
        data-visit-state="unlinked"
        className={cn(
          "flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-[#9a6b1f]/30 bg-[#f9f3e3] text-[#6b480e] dark:border-[#d6a437]/30 dark:bg-[#9a6b1f]/15 dark:text-[#f2d68a]",
          compact ? "px-2 py-1 text-xs" : "px-3 py-2 text-xs",
        )}
      >
        <CalendarOff aria-hidden="true" className="size-3.5 shrink-0" />
        <span className="font-semibold">{visitState.label}</span>
        {!readOnly && onSchedule ? (
          <button
            type="button"
            className="font-semibold text-[var(--att-primary)] underline underline-offset-2 hover:text-[var(--att-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)]"
            onClick={(event) => {
              event.stopPropagation();
              onSchedule();
            }}
          >
            Regularizar visita
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div
      data-visit-state="unknown"
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-[var(--att-border)] bg-[var(--att-surface-subtle)] text-[var(--att-ink-secondary)]",
        compact ? "px-2 py-1 text-xs" : "px-3 py-2 text-xs",
      )}
    >
      <CalendarSearch aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="font-medium">{visitState.label}</span>
      {!readOnly && onSchedule && atendimento.pipelineStage === "visita" ? (
        <button
          type="button"
          className="font-semibold text-[var(--att-primary)] underline underline-offset-2 hover:text-[var(--att-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)]"
          onClick={(event) => {
            event.stopPropagation();
            onSchedule();
          }}
        >
          Verificar na Agenda
        </button>
      ) : null}
    </div>
  );
}
