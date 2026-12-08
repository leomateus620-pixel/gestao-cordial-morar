import assert from "node:assert/strict";
import test from "node:test";
import {
  computePortfolioComposition,
  formatAttendanceInterestSummary,
  formatAttendanceNextCommitment,
  formatEffectiveAttendanceStatus,
  getAttendanceVisitState,
  shouldShowVisitStatus,
} from "./commitment";
import { attendanceEventLabel, type Atendimento } from "@/types/atendimento";

function makeAttendance(overrides: Partial<Atendimento> = {}): Atendimento {
  return {
    id: "att-1",
    clienteNome: "Marina Alves",
    telefone: "49999001122",
    contatoPreferencial: "whatsapp",
    finalidade: "compra",
    imobiliaria: "cordial",
    tipoImovel: "apartamento",
    dormitorios: "2",
    bairroInteresse: "Centro",
    origem: "site",
    prioridade: "media",
    status: "em_atendimento",
    pipelineStage: "primeiro_contato",
    criadoEm: "2026-12-01T14:00:00.000Z",
    atualizadoEm: "2026-12-07T14:00:00.000Z",
    historico: [],
    ...overrides,
  };
}

test("formatAttendanceNextCommitment formats step + today deadline in America/Sao_Paulo", () => {
  const now = new Date("2026-12-07T15:00:00.000Z"); // 12:00 BRT
  const att = makeAttendance({
    proximoPasso: "ligar_cliente",
    proximoRetorno: "2026-12-07T18:00:00.000Z", // 15:00 BRT
  });

  const commitment = formatAttendanceNextCommitment(att, now);
  assert.equal(commitment.urgency, "today");
  assert.equal(commitment.stepLabel, "Ligar para cliente");
  assert.equal(commitment.deadlineLabel, "Hoje, 15h");
  assert.equal(commitment.primaryText, "Ligar para cliente · Hoje, 15h");
  assert.equal(commitment.needsAction, false);
});

test("formatAttendanceNextCommitment handles date-only, step-only, overdue, and missing states", () => {
  const now = new Date("2026-12-07T15:00:00.000Z"); // 12:00 BRT

  const dateOnly = formatAttendanceNextCommitment(
    makeAttendance({ proximoPasso: undefined, proximoRetorno: "2026-12-07T18:00:00.000Z" }),
    now,
  );
  assert.equal(dateOnly.urgency, "today");
  assert.equal(dateOnly.primaryText, "Retorno hoje, 15h");

  const stepOnly = formatAttendanceNextCommitment(
    makeAttendance({ proximoPasso: "enviar_opcoes", proximoRetorno: undefined }),
    now,
  );
  assert.equal(stepOnly.urgency, "undated");
  assert.equal(stepOnly.primaryText, "Enviar opções de imóveis · Sem data");
  assert.equal(stepOnly.deadlineLabel, "Sem data");

  const missing = formatAttendanceNextCommitment(
    makeAttendance({ proximoPasso: undefined, proximoRetorno: undefined }),
    now,
  );
  assert.equal(missing.urgency, "missing");
  assert.equal(missing.primaryText, "Próxima ação a definir");
  assert.equal(missing.needsAction, true);

  const overdue = formatAttendanceNextCommitment(
    makeAttendance({
      proximoPasso: "enviar_opcoes",
      proximoRetorno: "2026-12-06T18:00:00.000Z", // yesterday 15:00 BRT
    }),
    now,
  );
  assert.equal(overdue.urgency, "overdue");
  assert.equal(overdue.deadlineLabel, "Ontem, 15h");
  assert.equal(overdue.overdueLabel, "Atrasado");
});

test("visit state and effective status never contradict legacy visita_agendada status", () => {
  const linked = makeAttendance({
    pipelineStage: "visita",
    status: "visita_agendada",
    visita: {
      id: "evt-1",
      imobiliaria: "cordial",
      inicio: "2026-12-08T18:00:00.000Z",
      local: "Centro",
    },
  });
  assert.equal(getAttendanceVisitState(linked).state, "linked");
  assert.equal(shouldShowVisitStatus(linked), true);
  assert.equal(formatEffectiveAttendanceStatus(linked), "Visita confirmada");

  const unlinked = makeAttendance({
    pipelineStage: "visita",
    status: "visita_agendada",
    visita: null,
  });
  assert.equal(getAttendanceVisitState(unlinked).state, "unlinked");
  assert.equal(shouldShowVisitStatus(unlinked), true);
  assert.equal(formatEffectiveAttendanceStatus(unlinked), "Visita sem compromisso vinculado");

  const unknown = makeAttendance({
    pipelineStage: "visita",
    status: "visita_agendada",
    visita: undefined,
  });
  assert.equal(getAttendanceVisitState(unknown).state, "unknown");
  assert.equal(shouldShowVisitStatus(unknown), true);
  assert.equal(formatEffectiveAttendanceStatus(unknown), "Visita (vínculo indisponível)");
});

test("formatAttendanceInterestSummary summarizes available fields gracefully", () => {
  assert.equal(
    formatAttendanceInterestSummary(makeAttendance()),
    "Compra · Apartamento de 2 dormitórios · Centro",
  );
  assert.equal(
    formatAttendanceInterestSummary(
      makeAttendance({
        finalidade: "aluguel",
        tipoImovel: "casa",
        dormitorios: "nao_aplica",
        bairroInteresse: undefined,
      }),
    ),
    "Aluguel · Casa",
  );
});

test("computePortfolioComposition derives active, lost, waiting, archived, overdue, and reported budget average", () => {
  const now = new Date("2026-12-07T15:00:00.000Z");
  const rows: Atendimento[] = [
    makeAttendance({
      id: "1",
      pipelineStage: "primeiro_contato",
      proximoRetorno: "2026-12-06T12:00:00.000Z",
      orcamentoMax: 400000,
    }),
    makeAttendance({
      id: "2",
      pipelineStage: "visita",
      proximoPasso: undefined,
      proximoRetorno: undefined,
      orcamentoMin: 200000,
      orcamentoMax: 300000,
    }),
    makeAttendance({ id: "3", pipelineStage: "perdido", status: "perdido" }),
    makeAttendance({ id: "4", pipelineStage: "em_espera", status: "aguardando_retorno" }),
    makeAttendance({ id: "5", pipelineStage: "arquivado", status: "arquivado" }),
  ];

  const comp = computePortfolioComposition(rows, now);
  assert.equal(comp.active, 2);
  assert.equal(comp.perdido, 1);
  assert.equal(comp.emEspera, 1);
  assert.equal(comp.arquivado, 1);
  assert.equal(comp.total, 5);
  assert.equal(comp.overdue, 1);
  assert.equal(comp.missingAction, 1);
  assert.equal(comp.budgetCount, 2);
  assert.equal(comp.ticketMedio, 325000);
});

test("attendanceEventLabel translates legacy and current event types consistently", () => {
  assert.equal(attendanceEventLabel("criacao"), "Atendimento criado");
  assert.equal(attendanceEventLabel("next_action"), "Próxima ação");
  assert.equal(attendanceEventLabel("next_return"), "Próximo retorno");
  assert.equal(attendanceEventLabel("stage_change"), "Etapa alterada");
});
