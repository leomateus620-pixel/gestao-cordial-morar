import { friendlyErrorMessage } from "@/lib/net/retry-read";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AtendimentoFormModal } from "@/components/atendimentos/AtendimentoFormModal";
import { AtendimentoHandoffDialog } from "@/components/atendimentos/AtendimentoHandoffDialog";
import { AtendimentoVisitDialog } from "@/components/atendimentos/AtendimentoVisitDialog";
import { canSeeAttendanceHandoffMessage } from "@/lib/access-control";
import type { ContactSubmission } from "@/lib/attendances/contact";
import {
  sendBrokerAssignmentEmail,
  sendFirstAttendanceEmail,
} from "@/lib/attendances/email.functions";
import { upsertAgendaEvent } from "@/lib/agenda/agenda.functions";
import { buildNextStepAgendaEvent } from "@/lib/atendimentos/next-step-event";
import { attendanceBeforeVisit, requestsAttendanceVisit } from "@/lib/atendimentos/visit-intent";
import { AGENDA_QUERY_KEY } from "@/hooks/useAgenda";
import { useSession } from "@/lib/auth-mock";
import { useAttendanceIntake, useAttendanceBrokers } from "@/hooks/useAttendances";
import type { Atendimento, AtendimentoCreateInput } from "@/types/atendimento";

/**
 * Compatibility wrapper for dashboard shortcuts.
 * Persiste o novo atendimento na nuvem (Supabase) via server function autenticada
 * e dispara o e-mail automático de agradecimento.
 */
export function NovoAtendimentoSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const qc = useQueryClient();
  const session = useSession();
  const [handoffAtendimento, setHandoffAtendimento] = useState<Atendimento | null>(null);
  const [visitAttendance, setVisitAttendance] = useState<Atendimento | null>(null);
  const intake = useAttendanceIntake();
  const brokers = useAttendanceBrokers(open);
  async function handleSubmit(input: AtendimentoCreateInput, submission?: ContactSubmission) {
    try {
      const visitRequested = requestsAttendanceVisit(input);
      const result = await intake.submit(
        visitRequested ? attendanceBeforeVisit(input) : input,
        submission,
      );
      if (result.kind === "needs_review") return result;
      if (result.kind !== "created" || result.replayed || !result.atendimento) return;
      const created = result.atendimento;
      if (visitRequested) {
        setVisitAttendance(created);
        onOpenChange(false);
      } else if (canSeeAttendanceHandoffMessage(session)) {
        setHandoffAtendimento(created);
      }
      // "Próximo passo" com data cria o evento correspondente na Agenda.
      void (async () => {
        try {
          const event = buildNextStepAgendaEvent(created, {
            id: session?.id,
            nome: session?.nome,
          });
          if (!event) return;
          await upsertAgendaEvent({ data: { input: event } });
          await qc.invalidateQueries({ queryKey: AGENDA_QUERY_KEY });
          toast.success("Próximo passo agendado na Agenda.");
        } catch {
          toast.error("Atendimento salvo, mas não foi possível criar o evento na Agenda.");
        }
      })();
      void (async () => {
        try {
          const res = await sendFirstAttendanceEmail({ data: { attendanceId: created.id } });
          if (res.status === "sent") {
            toast.success(`Atendimento de ${input.clienteNome} salvo e e-mail enviado ao cliente.`);
          } else if (res.status === "skipped" && res.reason === "no_email") {
            toast.success(
              `Atendimento de ${input.clienteNome} salvo. E-mail automático não enviado (cliente sem e-mail).`,
            );
          } else if (res.status === "skipped" && res.reason === "invalid_email") {
            toast.success(
              `Atendimento de ${input.clienteNome} salvo. E-mail automático não enviado (endereço inválido).`,
            );
          } else if (res.status === "failed") {
            toast.success(`Atendimento de ${input.clienteNome} salvo.`);
            toast.error("Não foi possível enviar o e-mail automático agora.");
          } else {
            toast.success(`Atendimento de ${input.clienteNome} salvo.`);
          }
        } catch {
          toast.success(`Atendimento de ${input.clienteNome} salvo.`);
          toast.error("Não foi possível enviar o e-mail automático agora.");
        }
      })();

      if (input.corretorId && input.corretorId !== "a_definir") {
        void (async () => {
          try {
            await sendBrokerAssignmentEmail({
              data: { attendanceId: created.id, corretorId: input.corretorId as string },
            });
          } catch {
            /* silencioso — a notificação in-app já foi disparada pelo trigger */
          }
        })();
      }
    } catch (err) {
      toast.error(
        submission?.intent === "register"
          ? "Não foi possível confirmar o registro. O texto foi mantido. Tente novamente para conferir a gravação."
          : friendlyErrorMessage(err, "Erro ao salvar atendimento."),
        { id: "atendimento-save-error", position: "top-center" },
      );
      throw err;
    }
  }

  return (
    <>
      <AtendimentoFormModal
        open={open}
        onOpenChange={onOpenChange}
        onSubmit={handleSubmit}
        brokerOptions={brokers.data}
      />
      <AtendimentoHandoffDialog
        atendimento={handoffAtendimento}
        autorNome={session?.nome}
        onClose={() => setHandoffAtendimento(null)}
      />
      {visitAttendance && (
        <AtendimentoVisitDialog
          id={visitAttendance.id}
          onClose={() => {
            setVisitAttendance(null);
            if (canSeeAttendanceHandoffMessage(session)) setHandoffAtendimento(visitAttendance);
          }}
        />
      )}
    </>
  );
}
