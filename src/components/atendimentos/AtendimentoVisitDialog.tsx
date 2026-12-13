import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AtendimentoActionForm } from "./AtendimentoActionsDialog";
import { AttendanceVisitAgendaLink } from "./AtendimentoVisitStatus";
import { buildLocalIso } from "./atendimento-action-utils";
import { useSession } from "@/lib/auth-mock";
import { canWriteAttendances } from "@/lib/access-control";
import {
  getAttendanceVisitPlan,
  scheduleAttendanceVisit,
  type AttendanceVisitSelection,
} from "@/lib/attendances/attendances.functions";
import { attendanceHistoryQueryKey, attendanceListQueryKey } from "@/lib/atendimentos/query-cache";
import { AGENDA_QUERY_KEY } from "@/hooks/useAgenda";
import { formatExactDateTime } from "@/services/atendimentos";
import type { Atendimento } from "@/types/atendimento";

const saveClass =
  "rounded-2xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60";

export function AtendimentoVisitDialog({
  id,
  onClose,
  onCloseAutoFocus,
  onSaved,
}: {
  id: string;
  onClose: () => void;
  onCloseAutoFocus?: (event: Event) => void;
  onSaved?: (atendimento: Atendimento) => void;
}) {
  const session = useSession();
  const canWrite = canWriteAttendances(session);
  const qc = useQueryClient();
  const [requestId] = useState(() => crypto.randomUUID());
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const submitting = useRef(false);
  const plan = useQuery({
    queryKey: ["attendance-visit-plan", session?.id, session?.perfil, id, requestId],
    queryFn: () => getAttendanceVisitPlan({ data: { id } }),
    enabled: canWrite,
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const atendimento = plan.data?.atendimento;
  const visit = plan.data?.visita;
  const alreadyInVisit = atendimento?.pipelineStage === "visita";

  async function save(selection: AttendanceVisitSelection) {
    if (submitting.current) return;
    if (!canWrite || !atendimento) throw new Error("Atendimento indisponível para edição.");
    submitting.current = true;
    setSaving(true);
    setFailure(null);
    try {
      const result = await scheduleAttendanceVisit({
        data: { id, version: atendimento.atualizadoEm, selection },
      });
      const patch = {
        status: "visita_agendada",
        pipelineStage: "visita",
        proximoPasso: "agendar_visita",
        proximoRetorno: result.visita.inicio,
        motivoPerda: undefined,
        visita: result.visita,
        atualizadoEm: result.updatedAt,
      } satisfies Partial<Atendimento>;
      const listKey = attendanceListQueryKey(session?.id);
      await qc.cancelQueries({ queryKey: listKey, exact: true });
      qc.setQueryData<Atendimento[]>(listKey, (current) =>
        current?.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      );
      onSaved?.({ ...atendimento, ...patch });
      void Promise.all([
        qc.invalidateQueries({ queryKey: listKey, exact: true, refetchType: "none" }),
        qc.invalidateQueries({ queryKey: attendanceHistoryQueryKey(id) }),
        qc.invalidateQueries({ queryKey: AGENDA_QUERY_KEY }),
        qc.invalidateQueries({ queryKey: ["equipe-performance"] }),
      ]);
      const time = formatExactDateTime(result.visita.inicio);
      toast.success(
        result.created
          ? `Visita agendada para ${time}.`
          : `Visita de ${time} vinculada ao atendimento.`,
      );
      onClose();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Não foi possível salvar a visita.");
      throw error;
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !submitting.current) onClose();
      }}
    >
      <DialogContent
        className="attendance-workspace att-dialog max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-3xl"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>
            {visit
              ? "Visita já agendada"
              : alreadyInVisit
                ? "Agendar visita"
                : "Agendar visita para avançar"}
          </DialogTitle>
          <DialogDescription>
            {atendimento && canWrite
              ? [
                  atendimento.clienteNome,
                  atendimento.imovel?.titulo ?? atendimento.imovelDescricao,
                  atendimento.corretorNome,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : "Atendimento e compromissos vinculados na Agenda."}
          </DialogDescription>
        </DialogHeader>

        {!canWrite || plan.isError ? (
          <div className="space-y-3 text-sm">
            <p role="alert">
              {canWrite ? plan.error?.message : "Você não tem permissão para agendar a visita."}
            </p>
            {canWrite && (
              <button
                type="button"
                className="font-semibold text-primary underline"
                onClick={() => void plan.refetch()}
              >
                Tentar novamente
              </button>
            )}
          </div>
        ) : plan.isPending ? (
          <p role="status" className="text-sm">
            Consultando visitas vinculadas…
          </p>
        ) : visit ? (
          <>
            <div className="space-y-1 text-sm">
              <p className="text-xs text-muted-foreground">
                Próxima visita futura vinculada ao atendimento.
              </p>
              <time dateTime={visit.inicio} className="block font-semibold">
                {formatExactDateTime(visit.inicio)}
              </time>
              {visit.local && <p>{visit.local}</p>}
              <AttendanceVisitAgendaLink visit={visit}>Abrir na Agenda</AttendanceVisitAgendaLink>
            </div>
            {failure && (
              <p role="alert" className="text-xs text-destructive">
                {failure}
              </p>
            )}
            <DialogFooter>
              <button
                type="button"
                className="px-4 py-2 text-xs font-semibold"
                onClick={onClose}
                disabled={saving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className={saveClass}
                disabled={saving || plan.isFetching}
                onClick={() =>
                  void save({
                    kind: "reuse",
                    id: visit.id,
                    inicio: visit.inicio,
                    local: visit.local,
                  }).catch(() => undefined)
                }
              >
                {saving
                  ? "Salvando..."
                  : alreadyInVisit
                    ? "Usar esta visita"
                    : "Usar visita e avançar"}
              </button>
            </DialogFooter>
          </>
        ) : atendimento ? (
          <AtendimentoActionForm
            kind="criar-visita"
            atendimento={atendimento}
            submitLabel={alreadyInVisit ? "Agendar visita" : "Agendar e mover para Visita"}
            onCancel={onClose}
            onSubmit={async (payload) => {
              if (payload.kind !== "criar-visita") return;
              const inicio = buildLocalIso(payload.data, payload.hora);
              if (!inicio) throw new Error("Data e horário inválidos.");
              if (Date.parse(inicio) <= Date.now())
                throw new Error("Informe uma data e um horário futuros para a visita.");
              await save({
                kind: "create",
                requestId,
                inicio,
                duracaoMin: payload.duracaoMin,
                local: payload.local,
                observacoes: payload.observacoes,
              });
            }}
          />
        ) : null}

        {failure && !plan.isError && (
          <button
            type="button"
            className="justify-self-start text-xs font-semibold text-primary underline"
            disabled={saving || plan.isFetching}
            onClick={() => {
              setFailure(null);
              void plan.refetch();
            }}
          >
            Consultar a visita novamente
          </button>
        )}
      </DialogContent>
    </Dialog>
  );
}
