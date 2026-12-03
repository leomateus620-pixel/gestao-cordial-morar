import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  FileDown,
  Inbox,
  LayoutGrid,
  List,
  Plus,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { useRegisterPageSearch } from "@/lib/page-search";
import { AtendimentoHistoryReportDialog } from "@/components/atendimentos/AtendimentoHistoryReportDialog";
import {
  AtendimentoHistoryPrintReport,
  type HistoryPrintPayload,
} from "@/components/atendimentos/AtendimentoHistoryPrintReport";
import { toast } from "sonner";
import { AtendimentoCard } from "@/components/atendimentos/AtendimentoCard";
import { AtendimentoStageExpandedView } from "@/components/atendimentos/AtendimentoStageExpandedView";
import type { AtendimentoCardDensity } from "@/components/atendimentos/AtendimentoCompactCard";
import {
  groupAttendancesByStage,
  isWorkspacePipelineStage,
} from "@/lib/atendimentos/stage-workspace";
import {
  attendanceWorkspaceView,
  expandAttendanceStage,
  parseAttendanceWorkspace,
} from "@/lib/atendimentos/workspace-navigation";
import { AtendimentoKanban } from "@/components/atendimentos/AtendimentoKanban";
import { AtendimentoVisitDialog } from "@/components/atendimentos/AtendimentoVisitDialog";
import { AtendimentoDetailDrawer } from "@/components/atendimentos/AtendimentoDetailDrawer";
import { AttendanceReadOnlyContext } from "@/components/atendimentos/attendance-read-only";
import { PipelineTrackSelector } from "@/components/atendimentos/PipelineTrackSelector";
import type { AtendimentoActionPayload } from "@/components/atendimentos/AtendimentoActionsDialog";
import { buildLocalIso } from "@/components/atendimentos/atendimento-action-utils";
import {
  AtendimentoFilters,
  countActiveAtendimentoFilters,
} from "@/components/atendimentos/AtendimentoFilters";
import { AtendimentoFormModal } from "@/components/atendimentos/AtendimentoFormModal";
import { AtendimentoSummaryCards } from "@/components/atendimentos/AtendimentoSummaryCards";
import { AtendimentoHandoffDialog } from "@/components/atendimentos/AtendimentoHandoffDialog";
import { EmptyState } from "@/components/shared/empty-state";
import {
  defaultAtendimentoFilters,
  attendanceHistoryQueryKey,
  useAttendances,
  type AtendimentoFilters as AtendimentoFiltersState,
  type AtendimentoPeriodFilter,
} from "@/hooks/useAttendances";
import { AGENDA_QUERY_KEY } from "@/hooks/useAgenda";
import { upsertAgendaEvent } from "@/lib/agenda/agenda.functions";
import { buildNextStepAgendaEvent } from "@/lib/atendimentos/next-step-event";
import { attendanceBeforeVisit, requestsAttendanceVisit } from "@/lib/atendimentos/visit-intent";

import { sendFirstAttendanceEmail } from "@/lib/attendances/email.functions";
import { addAttendanceNote, getAttendanceById } from "@/lib/attendances/attendances.functions";
import { useSession } from "@/lib/auth-mock";
import {
  canAccessModule,
  canDeleteAttendance,
  canWriteAttendances,
  canManageAttendanceAssignments,
  canSelfAssignAttendance,
  canManageAttendanceTerminalState,
  canSeeAttendanceHandoffMessage,
  canSeeFinancialInsights,
  isAdminUser,
} from "@/lib/access-control";
import {
  parseTrackParam,
  finalidadeToTrack,
  trackToFinalidade,
  trackLabel,
  type CommercialTrack,
} from "@/lib/atendimentos/track";
import { cn } from "@/lib/utils";
import { useApp } from "@/store/app-store";
import type {
  Atendimento,
  AtendimentoCreateInput,
  AtendimentoStatus,
  PipelineStage,
} from "@/types/atendimento";
import { ACTIVE_PIPELINE_STAGES, atendimentoStatusOptions } from "@/types/atendimento";
import type { AgendaEventInput } from "@/types/agenda";

export const Route = createFileRoute("/_app/atendimentos")({
  head: () => ({ meta: [{ title: "Atendimentos — Gestão Cordial" }] }),
  validateSearch: (
    search: {
      id?: unknown;
      clienteId?: unknown;
      track?: unknown;
      corretorId?: unknown;
      periodo?: unknown;
      imobiliaria?: unknown;
      status?: unknown;
      modo?: unknown;
      etapa?: unknown;
      origem?: unknown;
    } & SearchSchemaInput,
  ) => ({
    ...parseAttendanceWorkspace(search),
    id: typeof search.id === "string" ? search.id : undefined,
    clienteId: typeof search.clienteId === "string" ? search.clienteId : undefined,
    track: parseTrackParam(search.track),
    corretorId: parseBrokerId(search.corretorId),
    periodo: parseOperationalPeriod(search.periodo),
    imobiliaria: parseAgency(search.imobiliaria),
    status: parseAttendanceStatus(search.status),
  }),
  component: Page,
});

function Page() {
  const session = useSession();
  const readOnly = !canWriteAttendances(session);
  const canViewFinancialInsights = canSeeFinancialInsights(session);
  const canAssignBroker =
    canManageAttendanceAssignments(session) || canSelfAssignAttendance(session);
  const canManageTerminalState = canManageAttendanceTerminalState(session);
  const {
    id: highlightId,
    clienteId: clienteIdFilter,
    track,
    corretorId,
    periodo,
    imobiliaria,
    status,
    modo,
    etapa,
    origem,
  } = Route.useSearch();
  const workspace = attendanceWorkspaceView({ modo, etapa, origem });
  const view = workspace.kind === "lista" ? "list" : "kanban";
  const navigate = Route.useNavigate();
  const setTrack = (nextTrack: CommercialTrack) => {
    if (nextTrack === track) return;
    navigate({
      to: ".",
      search: (prev) => ({ ...prev, track: nextTrack, id: undefined }),
      resetScroll: false,
    });
    if (!etapa) setFallbackStage("primeiro_contato");
  };
  const [open, setOpen] = useState(false);
  const isAdmin = isAdminUser(session);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [printPayload, setPrintPayload] = useState<HistoryPrintPayload | null>(null);
  useEffect(() => {
    if (!printPayload) return;
    const t = window.setTimeout(() => window.print(), 150);
    return () => window.clearTimeout(t);
  }, [printPayload]);
  const [handoffAtendimento, setHandoffAtendimento] = useState<Atendimento | null>(null);
  const [query, setQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  useRegisterPageSearch({
    placeholder: "Buscar atendimentos: nome, telefone, bairro, origem, corretor…",
    value: query,
    onChange: setQuery,
  });
  const [filters, setFilters] = useState<AtendimentoFiltersState>(() => ({
    ...defaultAtendimentoFilters,
    corretor: corretorId ?? "todos",
    periodo: periodo ?? "todos",
    status: status ?? "todos",
  }));
  const activeFilterCount = countActiveAtendimentoFilters(filters);
  const applyFilters = (next: AtendimentoFiltersState) => {
    setFilters(next);
    void navigate({
      to: ".",
      search: (prev) => ({
        ...prev,
        corretorId: next.corretor === "todos" ? undefined : next.corretor,
        periodo: next.periodo === "todos" ? undefined : next.periodo,
        status: next.status === "todos" ? undefined : next.status,
      }),
      resetScroll: false,
    });
  };
  const [fallbackStage, setFallbackStage] = useState<PipelineStage>("primeiro_contato");
  const selectedStage = etapa ?? fallbackStage;
  const detailId = highlightId ?? null;
  const detailOrigin = useRef<string | null>(null);
  const detailWasOpen = useRef(false);
  const scrollPositions = useRef(new Map<string, number>());
  const overviewStage = useRef<PipelineStage | undefined>(undefined);
  const scrollScope = useRef("");
  const [density, setDensity] = useState<AtendimentoCardDensity>("compacta");
  useEffect(() => {
    try {
      const value = window.localStorage.getItem(`atendimentos:density:${session?.id}`);
      setDensity(value === "confortavel" ? "confortavel" : "compacta");
    } catch {
      /* Preference is optional. */
    }
  }, [session?.id]);
  function changeDensity(next: AtendimentoCardDensity) {
    setDensity(next);
    if (!session?.id) return;
    try {
      window.localStorage.setItem(`atendimentos:density:${session.id}`, next);
    } catch {
      /* Optional. */
    }
  }
  function setDetailId(id: string | null) {
    if (id) detailOrigin.current = id;
    void navigate({
      to: ".",
      search: (prev) => ({ ...prev, id: id ?? undefined }),
      replace: !id,
      resetScroll: false,
    });
  }
  function setSelectedStage(stage: PipelineStage) {
    if (!isWorkspacePipelineStage(stage)) return;
    void navigate({
      to: ".",
      search: (prev) => ({
        ...prev,
        etapa: stage,
        modo: prev.modo === "etapa" ? "etapa" : "funil",
      }),
      resetScroll: false,
    });
  }
  function setView(next: "kanban" | "list") {
    void navigate({
      to: ".",
      search: (prev) => ({ ...prev, modo: next === "list" ? "lista" : "funil" }),
      resetScroll: false,
    });
  }
  function expandStage(stage: PipelineStage) {
    if (!isWorkspacePipelineStage(stage)) return;
    if (workspace.kind !== "etapa") overviewStage.current = selectedStage;
    void navigate({
      to: ".",
      search: (prev) => expandAttendanceStage(prev, stage),
      resetScroll: false,
    });
  }
  const [editId, setEditId] = useState<string | null>(null);
  const [visitId, setVisitId] = useState<string | null>(null);
  const visitOrigin = useRef<Element | null>(null);
  const handoffAfterVisit = useRef<Atendimento | null>(null);
  /** Atendimento carregado sob demanda quando o link aponta para fora da lista. */
  const [deepLinkRecord, setDeepLinkAtendimento] = useState<
    (Atendimento & { scopeUserId?: string }) | null
  >(null);
  const deepLinkAtendimento = deepLinkRecord?.scopeUserId === session?.id ? deepLinkRecord : null;
  const unavailableDeepLink = useRef<string | null>(null);
  useEffect(() => {
    unavailableDeepLink.current = null;
  }, [session?.id]);
  const qc = useQueryClient();
  const setAgency = useApp((s) => s.setAgency);
  const {
    agency,
    allAtendimentos,
    searchOutsideScope,
    atendimentos,
    filteredAtendimentos: baseFilteredAtendimentos,
    trackCounts,
    brokers,
    stats,
    isLoading,
    isFetching,
    isReady,
    isError,
    error,
    refetch,
    addAtendimento,
    convertAtendimento,
    updateAtendimento,
    removeAtendimento,

    transitionStage,
  } = useAttendances(query, filters, track, { agency: imobiliaria });

  useEffect(() => {
    setFilters((current) => ({
      ...current,
      corretor: corretorId ?? "todos",
      periodo: periodo ?? "todos",
      status: status ?? "todos",
    }));
  }, [corretorId, periodo, status]);
  const grouped = useMemo(
    () => groupAttendancesByStage(baseFilteredAtendimentos, clienteIdFilter),
    [baseFilteredAtendimentos, clienteIdFilter],
  );
  const filteredAtendimentos = grouped.base;
  const stageStats = useMemo(
    () => ({ ...stats, pipeline: grouped.counts }),
    [stats, grouped.counts],
  );
  const scrollKey = JSON.stringify([
    session?.id,
    track,
    agency,
    clienteIdFilter,
    workspace.kind,
    workspace.kind === "etapa" ? selectedStage : null,
  ]);
  useEffect(() => {
    const remember = () => {
      scrollPositions.current.set(scrollScope.current, window.scrollY);
      if (scrollPositions.current.size > 24)
        scrollPositions.current.delete(scrollPositions.current.keys().next().value!);
    };
    window.addEventListener("scroll", remember, { passive: true });
    return () => window.removeEventListener("scroll", remember);
  }, []);
  useEffect(() => {
    if (isLoading) return;
    scrollScope.current = scrollKey;
    const frame = window.requestAnimationFrame(() => {
      const heading =
        workspace.kind === "etapa" ? document.getElementById("atendimento-stage-title") : null;
      const saved = scrollPositions.current.get(scrollKey);
      if (heading) heading.focus({ preventScroll: true });
      window.scrollTo({
        top: saved ?? (heading ? heading.getBoundingClientRect().top + window.scrollY - 112 : 0),
        behavior: "instant",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [scrollKey, isLoading, workspace.kind]);
  useEffect(() => {
    // Covers browser Back as well as the close button; a moved card falls back to the heading.
    if (detailWasOpen.current && !detailId && !editId) {
      const frame = window.requestAnimationFrame(() => restoreDetailFocus());
      detailWasOpen.current = false;
      return () => window.cancelAnimationFrame(frame);
    }
    detailWasOpen.current = Boolean(detailId);
  }, [detailId, editId]);
  function restoreDetailFocus() {
    const element = detailOrigin.current
      ? document.getElementById(`atendimento-open-${detailOrigin.current}`)
      : null;
    (element ?? document.getElementById("atendimento-stage-title"))?.focus({ preventScroll: true });
  }
  const detailAtendimento = useMemo(
    () =>
      atendimentos.find((a) => a.id === detailId) ??
      (deepLinkAtendimento?.id === detailId ? deepLinkAtendimento : null),
    [atendimentos, deepLinkAtendimento, detailId],
  );
  const editAtendimento = useMemo(
    () =>
      atendimentos.find((atendimento) => atendimento.id === editId) ??
      (deepLinkAtendimento?.id === editId ? deepLinkAtendimento : null),
    [atendimentos, deepLinkAtendimento, editId],
  );

  useEffect(() => {
    if (!highlightId || isError) return;
    const target =
      atendimentos.find((item) => item.id === highlightId) ??
      (deepLinkAtendimento?.id === highlightId ? deepLinkAtendimento : null);
    if (!target) {
      // Nunca concluir "não encontrado" antes de uma carga concluída com sucesso:
      // a lista só começa a carregar depois que a sessão é reconhecida.
      if (isLoading || !isReady) return;
      // Rede de segurança: o atendimento pode estar fora do recorte carregado
      // (filtro de imobiliária, cache antigo). Buscar o registro na nuvem.
      if (unavailableDeepLink.current === highlightId) return;
      unavailableDeepLink.current = highlightId;
      void (async () => {
        try {
          const result = await getAttendanceById({ data: { id: highlightId } });
          if (result.status === "ok") {
            setDeepLinkAtendimento({ ...result.atendimento, scopeUserId: session?.id });
            return;
          }
          if (result.status === "forbidden") {
            toast.error("Você não tem permissão para abrir este atendimento.");
            return;
          }
          toast.error("Atendimento não encontrado. Ele pode ter sido excluído.");
        } catch {
          toast.error("Não foi possível abrir o atendimento agora. Tente novamente.");
        }
      })();
      return;
    }
    unavailableDeepLink.current = null;
    const targetTrack = finalidadeToTrack(target.finalidade);
    if (!etapa && targetTrack !== "ambos" && targetTrack !== track) {
      navigate({
        to: ".",
        search: (prev) => ({ ...prev, track: targetTrack }),
        resetScroll: false,
        replace: true,
      });
    }
    if (!etapa) setFallbackStage(target.pipelineStage);
  }, [
    atendimentos,
    clienteIdFilter,
    corretorId,
    deepLinkAtendimento,
    session?.id,
    highlightId,
    etapa,
    imobiliaria,
    isError,
    isLoading,
    isFetching,
    isReady,
    navigate,
    periodo,
    status,
    track,
  ]);

  // First-open timing is closed only by the attendance detail drawer via the
  // backend RPC `mark_attendance_first_opened`, never from list rendering.

  const createNextStepMutation = useMutation({
    mutationFn: (input: AgendaEventInput) => upsertAgendaEvent({ data: { input } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: AGENDA_QUERY_KEY }),
  });

  useEffect(() => {
    if (isError && error) toast.error(error.message ?? "Erro ao carregar atendimentos.");
  }, [isError, error]);

  function requestVisit(id: string) {
    if (readOnly || visitId) return;
    visitOrigin.current = document.activeElement;
    setVisitId(id);
  }

  function closeVisit() {
    setVisitId(null);
    if (handoffAfterVisit.current) {
      setHandoffAtendimento(handoffAfterVisit.current);
      handoffAfterVisit.current = null;
    }
  }

  function restoreVisitFocus(event: Event, id: string) {
    event.preventDefault();
    const origin = visitOrigin.current;
    const card = Array.from(document.querySelectorAll<HTMLElement>("[data-attendance-card]"))
      .find((element) => element.dataset.attendanceCard === id && element.getClientRects().length);
    if (origin instanceof HTMLElement && origin.isConnected && origin !== document.body &&
        !origin.matches(":disabled") && origin.getClientRects().length) {
      origin.focus({ preventScroll: true });
    } else {
      const heading = document.getElementById("attendance-detail-title") ??
        card ?? document.getElementById("atendimento-stage-title") ?? document.getElementById("attendance-page-title");
      heading?.focus({ preventScroll: true });
    }
  }

  async function createAtendimento(input: AtendimentoCreateInput) {
    if (readOnly) throw new Error(READ_ONLY_MESSAGE);
    try {
      const visitRequested = requestsAttendanceVisit(input);
      const created = await addAtendimento(visitRequested ? attendanceBeforeVisit(input) : input);
      setOpen(false);
      if (visitRequested) {
        if (canSeeAttendanceHandoffMessage(session)) handoffAfterVisit.current = created;
        requestVisit(created.id);
      } else if (canSeeAttendanceHandoffMessage(session)) {
        setHandoffAtendimento(created);
      }
      // "Próximo passo" com data vira automaticamente um evento na Agenda
      // (que já sincroniza com o Google Agenda do responsável).
      void (async () => {
        try {
          const event = buildNextStepAgendaEvent(created, {
            id: session?.id,
            nome: session?.nome,
          });
          if (!event) return;
          await createNextStepMutation.mutateAsync(event);
          toast.success("Próximo passo agendado na Agenda.");
        } catch {
          toast.error("Atendimento salvo, mas não foi possível criar o evento na Agenda.");
        }
      })();

      // Dispara e-mail automático (server-side). Não bloqueia o cadastro.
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
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro ao salvar atendimento.";
      toast.error(message);
      throw err;
    }
  }

  async function handleConvert(id: string) {
    if (readOnly) throw new Error(READ_ONLY_MESSAGE);
    try {
      await convertAtendimento(id);
      toast.success("Cadastro criado em Clientes.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível converter.");
    }
  }

  async function handleAction(payload: AtendimentoActionPayload, atendimento: Atendimento) {
    if (readOnly) throw new Error(READ_ONLY_MESSAGE);
    try {
      if (payload.kind === "vincular-corretor") {
        await updateAtendimento({
          id: atendimento.id,
          patch: { corretorId: payload.corretorId, corretorNome: payload.corretorNome },
        });
        toast.success(`Corretor vinculado: ${payload.corretorNome}.`);
        return;
      }
      if (payload.kind === "criar-visita") {
        requestVisit(atendimento.id);
        return;
      }
      if (payload.kind === "criar-retorno") {
        const iso = buildLocalIso(payload.data, payload.hora || "09:00");
        if (!iso) throw new Error("Data inválida.");
        await updateAtendimento({
          id: atendimento.id,
          patch: {
            proximoRetorno: iso,
            proximoPasso: payload.proximoPasso,
            status: "aguardando_retorno",
          },
        });
        toast.success("Tarefa de retorno agendada.");
        return;
      }
      if (payload.kind === "registrar-historico") {
        await addAttendanceNote({
          data: {
            attendanceId: atendimento.id,
            texto: payload.texto,
          },
        });
        qc.invalidateQueries({ queryKey: attendanceHistoryQueryKey(atendimento.id) });
        toast.success("Histórico registrado.");
        return;
      }
      if (payload.kind === "motivo-perda") {
        await updateAtendimento({
          id: atendimento.id,
          patch: {
            status: "perdido",
            pipelineStage: "perdido",
            motivoPerda: payload.motivoPerda,
          },
        });
        toast.success("Atendimento marcado como perdido.");
        return;
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao executar ação.");
      throw err;
    }
  }

  async function handleStageChange(id: string, stage: PipelineStage) {
    if (readOnly) throw new Error(READ_ONLY_MESSAGE);
    if (stage === "visita") {
      requestVisit(id);
      return;
    }
    const atendimento = atendimentos.find((item) => item.id === id) ??
      (deepLinkAtendimento?.id === id ? deepLinkAtendimento : null);
    if (!atendimento) throw new Error("Atendimento não encontrado.");
    if (stage === "em_espera") {
      await updateAtendimento({
        id,
        patch: { pipelineStage: "em_espera", status: "aguardando_retorno" },
      });
      toast.success("Atendimento movido para a fila de espera.");
      return;
    }
    const reopening =
      atendimento.pipelineStage === "perdido" ||
      atendimento.pipelineStage === "em_espera" ||
      atendimento.pipelineStage === "arquivado" ||
      atendimento.status === "perdido" ||
      atendimento.status === "arquivado";
    if (reopening) {
      await updateAtendimento({
        id,
        patch: {
          pipelineStage: stage,
          status: "em_atendimento",
          motivoPerda: null,
        },
      });
      return;
    }
    await transitionStage(id, stage);
  }

  async function saveEditedAtendimento(input: AtendimentoCreateInput) {
    if (!editId || !editAtendimento) return;
    try {
      const visitRequested = requestsAttendanceVisit(input, editAtendimento);
      const patch = visitRequested ? attendanceBeforeVisit(input, editAtendimento) : input;
      await updateAtendimento({ id: editId, patch });
      setEditId(null);
      if (visitRequested) requestVisit(editId);
      else toast.success("Atendimento atualizado.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao atualizar atendimento.");
      throw error;
    }
  }

  async function deleteEditedAtendimento() {
    if (!editId) return;
    try {
      await removeAtendimento(editId);
      setEditId(null);
      setDetailId(null);
      toast.success("Atendimento excluído.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao excluir atendimento.");
      throw error;
    }
  }

  async function registerProposal(atendimento: Atendimento) {
    if (readOnly) throw new Error(READ_ONLY_MESSAGE);
    try {
      await updateAtendimento({
        id: atendimento.id,
        patch: {
          pipelineStage: "proposta",
          status: "proposta_enviada",
          proximoPasso: "aguardar_cliente",
        },
      });
      toast.success("Proposta registrada no atendimento.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao registrar proposta.");
    }
  }

  async function closeAtendimento(atendimento: Atendimento) {
    if (readOnly) throw new Error(READ_ONLY_MESSAGE);
    try {
      await updateAtendimento({
        id: atendimento.id,
        patch: {
          pipelineStage: "fechamento",
          status: "fechado",
        },
      });
      toast.success("Atendimento fechado.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao fechar atendimento.");
    }
  }

  const hasAtendimentos = atendimentos.length > 0;
  if (session && !canAccessModule(session, "atendimentos")) {
    return (
      <EmptyState
        title="Acesso a Atendimentos indisponível"
        description="Seu perfil não tem acesso a este módulo."
        icon={<Inbox className="size-5" />}
      />
    );
  }
  const activeFilteredCount = filteredAtendimentos.filter((atendimento) =>
    ACTIVE_PIPELINE_STAGES.includes(atendimento.pipelineStage),
  ).length;

  const headerActions = (
    <>
      <button
        type="button"
        onClick={() => setFiltersOpen((v) => !v)}
        aria-expanded={filtersOpen}
        aria-label="Filtros"
        title="Filtros"
        className={cn(
          "relative grid size-10 place-items-center rounded-full ring-1 transition",
          filtersOpen || activeFilterCount > 0
            ? "bg-white text-stone-900 ring-white"
            : "bg-white/10 text-white ring-white/20 hover:bg-white/15",
        )}
      >
        <SlidersHorizontal className="size-4" />
        {activeFilterCount > 0 && (
          <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-orange-400 text-[10px] font-bold text-stone-900">
            {activeFilterCount}
          </span>
        )}
      </button>
      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={() => applyFilters(defaultAtendimentoFilters)}
          aria-label="Limpar filtros"
          title="Limpar filtros"
          className="grid size-10 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/20 transition hover:bg-white/15"
        >
          <RotateCcw className="size-4" />
        </button>
      )}
      {isAdmin && (
        <button
          type="button"
          onClick={() => setHistoryOpen(true)}
          aria-label="Histórico em PDF"
          title="Histórico em PDF"
          className="inline-flex h-10 items-center gap-2 rounded-full bg-white/10 px-3 text-sm font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/15"
        >
          <FileDown className="size-4" />
          <span className="hidden xl:inline">Histórico em PDF</span>
        </button>
      )}
      {readOnly ? null : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group inline-flex h-10 items-center gap-1.5 rounded-full bg-orange-400 px-4 text-sm font-semibold text-stone-900 shadow-[0_10px_24px_-12px_rgba(251,146,60,0.75)] ring-1 ring-orange-300/40 transition hover:bg-orange-300 active:scale-[0.98]"
        >
          <Plus className="size-4 transition-transform group-hover:rotate-90" />
          <span className="hidden sm:inline">Novo atendimento</span>
          <span className="sm:hidden">Novo</span>
        </button>
      )}
    </>
  );

  return (
    <AttendanceReadOnlyContext.Provider value={readOnly}>
      <div className="space-y-3">
        {workspace.kind !== "etapa" ? (
          <section className="relative overflow-hidden rounded-[1.4rem] bg-[linear-gradient(120deg,#174d61_0%,#1e647d_60%,#244a52_100%)] px-4 py-3 text-white shadow-[0_18px_40px_-26px_rgba(23,27,33,0.55)] ring-1 ring-white/12 md:px-5">
            <span className="pointer-events-none absolute -right-10 -top-16 size-40 rounded-full bg-cyan-200/10 blur-3xl" />
            <div className="relative flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/12 ring-1 ring-white/18">
                  <Inbox className="size-[18px] text-orange-200" />
                </span>
                <h1 id="attendance-page-title" tabIndex={-1} className="truncate font-display text-lg font-semibold tracking-tight sm:text-xl">
                  Atendimentos
                </h1>
                <div className="ml-auto flex shrink-0 items-center gap-2 lg:hidden">
                  {headerActions}
                </div>
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <div className="min-w-0 flex-1 lg:flex-none">
                  <PipelineTrackSelector
                    value={track}
                    onChange={setTrack}
                    counts={trackCounts}
                    compact
                  />
                </div>
                <div className="hidden items-center gap-2 lg:flex">{headerActions}</div>
              </div>
            </div>
          </section>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-lg font-semibold tracking-tight">Atendimentos</h1>
            {readOnly ? null : (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Plus className="size-4" />
                Novo atendimento
              </button>
            )}
          </div>
        )}

        {isAdmin && (
          <AtendimentoHistoryReportDialog
            open={historyOpen}
            onOpenChange={setHistoryOpen}
            brokers={brokers}
            atendimentos={atendimentos}
            onPrint={(payload) => {
              setHistoryOpen(false);
              setPrintPayload({ ...payload });
            }}
          />
        )}
        {isAdmin && printPayload && <AtendimentoHistoryPrintReport payload={printPayload} />}

        <AtendimentoFilters
          toolbar={false}
          open={filtersOpen}
          filters={filters}
          onFiltersChange={applyFilters}
          brokerOptions={brokers}
        />

        {agency !== "todas" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-muted/60 px-4 py-2 text-xs">
            <span>
              Mostrando só <strong>{agency === "cordial" ? "Cordial" : "Morar"}</strong>
              {allAtendimentos.length - atendimentos.length > 0
                ? ` · ${allAtendimentos.length - atendimentos.length} atendimento(s) da outra imobiliária ocultos`
                : ""}
            </span>
            <button
              type="button"
              className="font-semibold text-primary underline"
              onClick={() => {
                setAgency("todas");
                if (imobiliaria)
                  navigate({ to: ".", search: (prev) => ({ ...prev, imobiliaria: undefined }) });
              }}
            >
              Mostrar todas
            </button>
          </div>
        )}

        {searchOutsideScope.length > 0 && (
          <div className="space-y-1 rounded-2xl border border-border bg-muted/60 px-4 py-2 text-xs">
            <p className="font-semibold">
              {searchOutsideScope.length} encontrado(s) fora desta aba ou filtro:
            </p>
            <ul className="space-y-1">
              {searchOutsideScope.slice(0, 6).map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    className="text-left text-primary underline"
                    onClick={() => {
                      setAgency("todas");
                      setFilters({ ...defaultAtendimentoFilters });
                      const t = finalidadeToTrack(a.finalidade);
                      navigate({
                        to: ".",
                        search: (prev) => ({
                          ...prev,
                          imobiliaria: undefined,
                          corretorId: undefined,
                          periodo: undefined,
                          status: undefined,
                          id: a.id,
                          etapa: undefined,
                          track: t === "ambos" ? prev.track : t,
                        }),
                      });
                      detailOrigin.current = a.id;
                    }}
                  >
                    {a.clienteNome} · {a.finalidade === "aluguel" ? "Aluguéis" : "Vendas"} ·{" "}
                    {a.imobiliaria === "morar"
                      ? "Morar"
                      : a.imobiliaria === "cordial"
                        ? "Cordial"
                        : "Ambas"}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <AtendimentoSummaryCards
          stats={stageStats}
          selectedStage={selectedStage}
          onStageChange={setSelectedStage}
          onExpandStage={expandStage}
          showInsights={workspace.kind !== "etapa"}
          canViewFinancialInsights={canViewFinancialInsights}
        />

        {workspace.kind === "etapa" ? (
          <AtendimentoStageExpandedView
            key={`${workspace.stage}:${track}:${agency}`}
            stage={workspace.stage}
            atendimentos={grouped.byStage[workspace.stage]}
            context={`${trackLabel(track)} · ${agency === "todas" ? "Todas as imobiliárias" : agency === "cordial" ? "Cordial" : "Morar"}${clienteIdFilter ? " · Recorte por cliente" : ""} · Filtros globais aplicados`}
            onBack={() =>
              void navigate({
                to: ".",
                search: (prev) => ({
                  ...prev,
                  modo: workspace.returnTo,
                  etapa: isWorkspacePipelineStage(overviewStage.current)
                    ? overviewStage.current
                    : prev.etapa,
                }),
                resetScroll: false,
              })
            }
            backLabel={workspace.returnTo === "lista" ? "Voltar à lista" : "Voltar ao funil"}
            onOpen={(a) => setDetailId(a.id)}
            onStageChange={handleStageChange}
            isLoading={isLoading}
            isFetching={isFetching}
            isError={isError}
            onRetry={() => void refetch()}
            globalEmptyState={
              !hasAtendimentos
                ? "crm-empty"
                : !filteredAtendimentos.length
                  ? "filtered-empty"
                  : undefined
            }
            density={density}
            onDensityChange={changeDensity}
          />
        ) : (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 px-1">
              <div>
                <h2 className="text-sm font-semibold tracking-tight">CRM comercial</h2>
                <p className="text-[11px] text-foreground/50">
                  {activeFilteredCount} ativo{activeFilteredCount === 1 ? "" : "s"}
                  {filteredAtendimentos.length !== activeFilteredCount
                    ? ` · ${filteredAtendimentos.length} no recorte atual`
                    : " no recorte atual"}
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-full bg-white/55 p-1 shadow-sm">
                <button
                  type="button"
                  onClick={() => setView("kanban")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] transition",
                    view === "kanban"
                      ? "bg-teal-700 text-white shadow"
                      : "text-teal-800 hover:bg-teal-700/8",
                  )}
                >
                  <LayoutGrid className="size-3" /> Funil
                </button>
                <button
                  type="button"
                  onClick={() => setView("list")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] transition",
                    view === "list"
                      ? "bg-teal-700 text-white shadow"
                      : "text-teal-800 hover:bg-teal-700/8",
                  )}
                >
                  <List className="size-3" /> Lista
                </button>
              </div>
            </div>

            {isLoading ? (
              <EmptyState
                title="Carregando atendimentos..."
                description="Buscando registros na nuvem."
                icon={<Inbox className="size-5" />}
              />
            ) : isError && !filteredAtendimentos.length ? (
              <EmptyState
                title="Não foi possível carregar os atendimentos."
                description={error?.message ?? "Verifique sua conexão e tente novamente."}
                icon={<Inbox className="size-5" />}
                action={
                  <button
                    type="button"
                    onClick={() => void refetch()}
                    className="rounded-xl bg-teal-800 px-4 py-2.5 text-xs font-bold text-white"
                  >
                    Tentar novamente
                  </button>
                }
              />
            ) : filteredAtendimentos.length > 0 ? (
              view === "kanban" ? (
                <AtendimentoKanban
                  atendimentos={filteredAtendimentos}
                  selectedStage={selectedStage}
                  onSelectedStageChange={setSelectedStage}
                  highlightId={highlightId}
                  onOpenDetail={(a) => setDetailId(a.id)}
                  onStageChange={handleStageChange}
                  onAction={handleAction}
                  brokerOptions={brokers}
                />
              ) : (
                <div className="grid gap-3 xl:grid-cols-2">
                  {filteredAtendimentos.map((atendimento) => (
                    <div
                      key={atendimento.id}
                      className={
                        highlightId === atendimento.id
                          ? "rounded-3xl ring-2 ring-orange-400 ring-offset-2 ring-offset-background transition"
                          : undefined
                      }
                      onClick={(e) => {
                        if ((e.target as HTMLElement).closest("button,select,textarea,input,a"))
                          return;
                        setDetailId(atendimento.id);
                      }}
                    >
                      <AtendimentoCard
                        atendimento={atendimento}
                        onOpen={(item) => setDetailId(item.id)}
                        onStageChange={handleStageChange}
                        onAction={handleAction}
                        brokerOptions={brokers}
                      />
                    </div>
                  ))}
                </div>
              )
            ) : hasAtendimentos ? (
              <EmptyState
                title="Nenhum atendimento encontrado com os filtros atuais."
                description="Ajuste a busca ou os filtros para ver outros registros."
                icon={<Inbox className="size-5" />}
              />
            ) : (
              <EmptyState
                title="Nenhum atendimento cadastrado ainda."
                description={
                  readOnly
                    ? "Ainda não há atendimentos para consultar."
                    : "Clique em Novo atendimento para registrar o primeiro contato comercial."
                }
                icon={<Inbox className="size-5" />}
                action={
                  readOnly ? undefined : (
                    <button
                      type="button"
                      onClick={() => setOpen(true)}
                      className="inline-flex items-center gap-2 rounded-2xl bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-teal-700/25 transition hover:bg-teal-800 active:scale-[0.98]"
                    >
                      <Plus className="size-3.5" />
                      Novo atendimento
                    </button>
                  )
                }
              />
            )}
          </section>
        )}

        <AtendimentoDetailDrawer
          atendimento={detailAtendimento}
          open={detailId !== null}
          onOpenChange={(o) => {
            if (!o) setDetailId(null);
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restoreDetailFocus();
          }}
          onStageChange={handleStageChange}
          onAction={handleAction}
          onEdit={(atendimento) => {
            setDetailId(null);
            setEditId(atendimento.id);
          }}
          onConvert={handleConvert}
          onRegisterProposal={registerProposal}
          onCloseAttendance={closeAtendimento}
          brokerOptions={brokers}
          canAssignBroker={canAssignBroker}
          canManageTerminalState={canManageTerminalState}
        />

        {visitId && (
          <AtendimentoVisitDialog
            key={`${session?.id}:${visitId}`}
            id={visitId}
            onClose={closeVisit}
            onCloseAutoFocus={(event) => restoreVisitFocus(event, visitId)}
            onSaved={(updated) =>
              setDeepLinkAtendimento((current) =>
                current?.id === updated.id ? { ...current, ...updated } : current,
              )
            }
          />
        )}

        {open && !readOnly && (
          <AtendimentoFormModal
            open={open}
            onOpenChange={setOpen}
            onSubmit={createAtendimento}
            brokerOptions={brokers}
            presetTrack={track}
          />
        )}
        <AtendimentoHandoffDialog
          atendimento={handoffAtendimento}
          autorNome={session?.nome}
          onClose={() => setHandoffAtendimento(null)}
        />
        {!readOnly && editId && editAtendimento ? (
          <AtendimentoFormModal
            open
            onOpenChange={(nextOpen) => {
              if (!nextOpen) setEditId(null);
            }}
            onSubmit={saveEditedAtendimento}
            initialValue={editAtendimento}
            brokerOptions={brokers}
            canDelete={canDeleteAttendance(session, editAtendimento)}
            onDelete={deleteEditedAtendimento}
          />
        ) : null}
      </div>
    </AttendanceReadOnlyContext.Provider>
  );
}

const READ_ONLY_MESSAGE = "Perfil somente de consulta: não é possível alterar atendimentos.";

const BROKER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const operationalPeriods = new Set<AtendimentoPeriodFilter>([
  "mes",
  "hoje",
  "sete_dias",
  "ultimos_30",
  "trimestre",
  "ano",
]);
const attendanceStatuses = new Set<AtendimentoStatus>(
  atendimentoStatusOptions.map((option) => option.value),
);

function parseBrokerId(value: unknown) {
  return typeof value === "string" && BROKER_ID_PATTERN.test(value) ? value : undefined;
}

function parseOperationalPeriod(value: unknown): AtendimentoPeriodFilter | undefined {
  return typeof value === "string" && operationalPeriods.has(value as AtendimentoPeriodFilter)
    ? (value as AtendimentoPeriodFilter)
    : undefined;
}

function parseAgency(value: unknown): "todas" | "cordial" | "morar" | undefined {
  return value === "todas" || value === "cordial" || value === "morar" ? value : undefined;
}

function parseAttendanceStatus(value: unknown): AtendimentoStatus | undefined {
  return typeof value === "string" && attendanceStatuses.has(value as AtendimentoStatus)
    ? (value as AtendimentoStatus)
    : undefined;
}
