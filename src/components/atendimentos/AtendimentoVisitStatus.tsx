import { CalendarCheck2, ExternalLink } from "lucide-react";
import { useAttendanceReadOnly } from "./attendance-read-only";
import { useSession } from "@/lib/auth-mock";
import { canAccessModule } from "@/lib/access-control";
import { formatExactDateTime } from "@/services/atendimentos";
import type { Atendimento, AtendimentoVisita } from "@/types/atendimento";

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
      className="inline-flex items-center gap-1 font-semibold text-primary underline underline-offset-2"
    >
      {children}
      <span className="sr-only"> em nova aba</span>
      <ExternalLink aria-hidden="true" className="size-3" />
    </a>
  );
}

export function AtendimentoVisitStatus({
  atendimento,
  onSchedule,
}: {
  atendimento: Atendimento;
  onSchedule: () => void;
}) {
  const readOnly = useAttendanceReadOnly();
  if (atendimento.pipelineStage !== "visita" || atendimento.visita === undefined || readOnly)
    return null;
  const visit = atendimento.visita;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-stone-500/8 px-2.5 py-2 text-xs">
      <CalendarCheck2 aria-hidden="true" className="size-3.5 shrink-0" />
      {visit ? (
        <>
          <span className="font-semibold">Visita agendada</span>
          <time dateTime={visit.inicio}>{formatExactDateTime(visit.inicio)}</time>
          <AttendanceVisitAgendaLink visit={visit}>Ver compromisso</AttendanceVisitAgendaLink>
        </>
      ) : (
        <>
          <span className="font-semibold">Visita não agendada</span>
          <button
            type="button"
            className="font-semibold text-primary underline underline-offset-2"
            onClick={(event) => {
              event.stopPropagation();
              onSchedule();
            }}
          >
            Regularizar visita
          </button>
        </>
      )}
    </div>
  );
}
