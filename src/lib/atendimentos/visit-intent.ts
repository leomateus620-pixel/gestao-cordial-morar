import type { Atendimento, AtendimentoCreateInput } from "@/types/atendimento";

export function requestsAttendanceVisit(
  input: Pick<AtendimentoCreateInput, "pipelineStage" | "status">,
  current?: Pick<Atendimento, "pipelineStage" | "status"> | null,
) {
  return (
    (input.pipelineStage === "visita" && current?.pipelineStage !== "visita") ||
    (input.status === "visita_agendada" && current?.status !== "visita_agendada")
  );
}

export function attendanceBeforeVisit(input: AtendimentoCreateInput, current?: Atendimento) {
  return {
    ...input,
    pipelineStage: current?.pipelineStage ?? "primeiro_contato",
    status: current?.status ?? "novo",
    proximoRetorno: current?.proximoRetorno,
    proximoPasso: current?.proximoPasso,
    motivoPerda: current?.motivoPerda,
  } satisfies AtendimentoCreateInput;
}
