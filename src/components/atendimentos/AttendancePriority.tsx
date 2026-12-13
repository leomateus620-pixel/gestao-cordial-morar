import {
  CalendarCheck2,
  CalendarClock,
  CalendarPlus,
  ChevronRight,
  ClockAlert,
  CalendarX2,
} from "lucide-react";
import {
  formatAttendanceNextCommitment,
  formatRelativeSaoPauloDateTime,
  shouldShowVisitStatus,
} from "@/lib/atendimentos/commitment";
import { useAttendanceReadOnly } from "./attendance-read-only";
import { AttendanceVisitAgendaLink } from "./AtendimentoVisitStatus";
import type { Atendimento, PipelineStage } from "@/types/atendimento";
import { saoPauloKeyOf } from "@/lib/dates";

const absolute = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});
type Props = {
  detail?: boolean;
  item: Atendimento;
  onStageChange: (id: string, stage: PipelineStage) => void;
  onReturn?: (item: Atendimento) => void;
  onOpen: (item: Atendimento) => void;
};
export function AttendancePriority({ item, onStageChange, onReturn, onOpen, detail }: Props) {
  const readOnly = useAttendanceReadOnly();
  const c = formatAttendanceNextCommitment(item);
  const expired = c.urgency === "overdue";
  const visit = shouldShowVisitStatus(item);
  const repair = visit && item.visita === null;
  const unknown = visit && item.visita === undefined;
  const when = c.isoDate && new Date(c.isoDate);
  const days = when
    ? Math.round(
        (Date.parse(saoPauloKeyOf(new Date())) - Date.parse(saoPauloKeyOf(when))) / 86400000,
      )
    : 0;
  const overdue =
    days > 0 ? "Vencido há " + days + (days === 1 ? " dia" : " dias") : "Vencido hoje";
  const lost = ["perdido", "arquivado"].includes(item.pipelineStage);
  if (lost)
    return (
      <p className="att-reason">
        {item.motivoPerda ||
          (item.pipelineStage === "perdido" ? "Perdido · sem motivo informado" : "Arquivado")}
      </p>
    );
  const linked = visit && item.visita;
  const primary = repair
    ? readOnly
      ? "Visita sem vínculo"
      : "Regularizar visita"
    : unknown
      ? detail
        ? "Vínculo da visita indisponível"
        : "Consultar vínculo da visita"
      : expired
        ? "Retorno " + overdue.toLowerCase()
        : linked
          ? "Visita " +
            (formatRelativeSaoPauloDateTime(linked.inicio, new Date(), { lowercaseDay: true }) ??
              "na Agenda")
          : !when
            ? readOnly
              ? "Retorno sem data"
              : "Definir retorno"
            : (item.pipelineStage === "em_espera" ? "Retomar " : "Retorno ") +
              c.deadlineLabel?.toLowerCase();
  const info = repair
    ? expired
      ? overdue + " · sem vínculo na agenda"
      : "Sem vínculo na agenda"
    : unknown
      ? expired
        ? overdue + " · vínculo indisponível"
        : "Agenda indisponível"
      : linked && !expired
        ? null
        : c.stepLabel;
  const Icon = expired
    ? ClockAlert
    : repair || unknown
      ? CalendarX2
      : linked
        ? CalendarCheck2
        : when
          ? CalendarClock
          : CalendarPlus;
  const action = () =>
    repair
      ? onStageChange(item.id, "visita")
      : unknown || !onReturn
        ? onOpen(item)
        : onReturn(item);
  const content = (
    <>
      <Icon size={17} aria-hidden />
      <span>
        <strong>{primary}</strong>
        {(info || expired) && (
          <small>
            {info}
            {expired && when && (
              <>
                {" "}
                {info ? " · " : ""}
                <time dateTime={c.isoDate!}>{absolute.format(when)}</time>
              </>
            )}
          </small>
        )}
      </span>
    </>
  );
  if (unknown && detail)
    return (
      <div className="att-next" data-kind="visit">
        {content}
      </div>
    );
  if (linked && !expired)
    return (
      <div className="att-next" data-kind="visit" title={absolute.format(new Date(linked.inicio))}>
        {content}
        <AttendanceVisitAgendaLink visit={linked}>Agenda</AttendanceVisitAgendaLink>
      </div>
    );
  const props = {
    className: "att-next",
    "data-kind": expired ? "late" : repair || unknown ? "visit" : c.urgency,
    title: when ? absolute.format(when) + " (Brasília)" : undefined,
  };
  return readOnly ? (
    <div {...props}>{content}</div>
  ) : (
    <button
      type="button"
      {...props}
      onClick={(event) => {
        // WebKit does not always focus a tapped button. Preserve the return target for Radix.
        event.currentTarget.focus({ preventScroll: true });
        action();
      }}
    >
      {content}
      <ChevronRight size={16} aria-hidden />
    </button>
  );
}
