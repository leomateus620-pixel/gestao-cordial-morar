import {
  operationalScroller,
  operationalScrollY,
} from "@/components/operacao/useOperationalViewport";
import type { ContactSubmission } from "@/lib/attendances/contact";
import { useIsDesktopViewport } from "@/lib/atendimentos/use-media-query";
import "@/components/atendimentos/atendimentos.css";
import { attendanceDateRange } from "@/lib/atendimentos/period";
import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Clock3,
  Info,
  BarChart3,
  FileDown,
  Inbox,
  LayoutGrid,
  List,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useRegisterPageSearch } from "@/lib/page-search";
import { AtendimentoHistoryReportDialog } from "@/components/atendimentos/AtendimentoHistoryReportDialog";
import {
  AtendimentoHistoryPrintReport,
  type HistoryPrintPayload,
} from "@/components/atendimentos/AtendimentoHistoryPrintReport";
import { toast } from "sonner";
import { AtendimentoStageExpandedView } from "@/components/atendimentos/AtendimentoStageExpandedView";
import type { AtendimentoCardDensity } from "@/components/atendimentos/AtendimentoCompactCard";
import { AtendimentoListView } from "@/components/atendimentos/AtendimentoListView";
import {
  groupAttendancesByStage,
  isWorkspacePipelineStage,
} from "@/lib/atendimentos/stage-workspace";
import {
  attendanceWorkspaceView,
  expandAttendanceStage,
  parseAttendanceWorkspace,
} from "@/lib/atendimentos/workspace-navigation";
import { computePortfolioComposition } from "@/lib/atendimentos/commitment";
import { AtendimentoKanban } from "@/components/atendimentos/AtendimentoKanban";
import { AtendimentoVisitDialog } from "@/components/atendimentos/AtendimentoVisitDialog";
import { AtendimentoDetailDrawer } from "@/components/atendimentos/AtendimentoDetailDrawer";
import { AttendanceReadOnlyContext } from "@/components/atendimentos/attendance-read-only";
import { PipelineTrackSelector } from "@/components/atendimentos/PipelineTrackSelector";
import {
  AtendimentoActionsDialog,
  type AtendimentoActionPayload,
} from "@/components/atendimentos/AtendimentoActionsDialog";
import { buildLocalIso } from "@/components/atendimentos/atendimento-action-utils";
import { AtendimentoFilters } from "@/components/atendimentos/AtendimentoFilters";
import {
  countActiveAtendimentoFilters,
  getActiveAtendimentoFilterChips,
} from "@/components/atendimentos/active-filters";
import { AtendimentoFormModal } from "@/components/atendimentos/AtendimentoFormModal";
import {
  AtendimentoSummaryCards,
  PortfolioCompositionPopover,
} from "@/components/atendimentos/AtendimentoSummaryCards";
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
  trackLabel,
  type CommercialTrack,
} from "@/lib/atendimentos/track";
import { isAtendimentoOverdue } from "@/services/atendimentos";
import { cn } from "@/lib/utils";
import { useApp } from "@/store/app-store";
import type {
  Atendimento,
  AtendimentoCreateInput,
  AtendimentoStatus,
  PipelineStage,
} from "@/types/atendimento";
import {
  ACTIVE_PIPELINE_STAGES,
  atendimentoStatusOptions,
  pipelineStageLabel,
} from "@/types/atendimento";
import type { AgendaEventInput } from "@/types/agenda";

export const Route = createFileRoute("/_app/atendimentos")({
  head: () => ({ meta: [{ title: "Atendimentos — Gestão Cordial" }] }),
  validateSearch: (
    search: {
      id?: unknown;
      contato?: unknown;
      clienteId?: unknown;
      track?: unknown;
      corretorId?: unknown;
      periodo?: unknown;
      inicio?: unknown;
      fim?: unknown;
      imobiliaria?: unknown;
      status?: unknown;
      modo?: unknown;
      etapa?: unknown;
      origem?: unknown;
      atrasados?: unknown;
    } & SearchSchemaInput,
  ) => {
    const custom =
      search.periodo === "personalizado"
        ? attendanceDateRange(search.inicio, search.fim)
        : undefined;
    return {
      ...parseAttendanceWorkspace(search),
      id: typeof search.id === "string" ? search.id : undefined,
      contato:
        typeof search.contato === "string" &&
        /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(search.contato)
          ? search.contato
          : undefined,
      clienteId: typeof search.clienteId === "string" ? search.clienteId : undefined,
      track: parseTrackParam(search.track),
      corretorId: parseBrokerId(search.corretorId),
      periodo: custom ? ("personalizado" as const) : parseOperationalPeriod(search.periodo),
      inicio: custom?.start,
      fim: custom?.end,
      imobiliaria: parseAgency(search.imobiliaria),
      status: parseAttendanceStatus(search.status),
      atrasados: search.atrasados === "1" || search.atrasados === true ? ("1" as const) : undefined,
    };
  },
  component: Page,
});

function Page() {
  const session = useSession();
  const desktop = useIsDesktopViewport();
  const readOnly = !canWriteAttendances(session);
  const canViewFinancialInsights = canSeeFinancialInsights(session);
  const canAssignBroker =
    canManageAttendanceAssignments(session) || canSelfAssignAttendance(session);
  const canManageTerminalState = canManageAttendanceTerminalState(session);
  const {
    id: highlightId,
    contato,
    clienteId: clienteIdFilter,
    track,
    corretorId,
    periodo,
    inicio,
    fim,
    imobiliaria,
    status,
    modo,
    etapa,
    origem,
    atrasados,
  } = Route.useSearch();
  const overdueOnly = atrasados === "1";
  const workspace = attendanceWorkspaceView({ modo, etapa, origem });
  const view = workspace.kind === "lista" ? "list" : "kanban";
  const navigate = Route.useNavigate();

  const perTrack = useRef(
    new Map<
      CommercialTrack,
      { overdue: boolean; stage: PipelineStage; previous?: PipelineStage }
    >(),
  );
  const stageBeforeOverdue = useRef<PipelineStage | undefined>(undefined);
  const setTrack = (nextTrack: CommercialTrack) => {
    if (nextTrack === track) return;
    perTrack.current.set(track, {
      overdue: overdueOnly,
      stage: selectedStage,
      previous: stageBeforeOverdue.current,
    });
    const saved = perTrack.current.get(nextTrack);
    stageBeforeOverdue.current = saved?.previous;
    setFallbackStage("primeiro_contato");
    void navigate({
      to: ".",
      search: (prev) => ({
        ...prev,
        track: nextTrack,
        id: undefined,
        etapa: saved?.stage,
        atrasados: saved?.overdue ? "1" : undefined,
      }),
      resetScroll: false,
    });
  };

  const setOverdueOnly = (next: boolean) => {
    if (next) stageBeforeOverdue.current = selectedStage;
    const urgent = baseScopedAtendimentos
      .filter((item) => isAtendimentoOverdue(item))
      .sort((a, b) => (a.proximoRetorno ?? "").localeCompare(b.proximoRetorno ?? ""));
    const focusStage = next ? urgent[0]?.pipelineStage : stageBeforeOverdue.current;
    void navigate({
      to: ".",
      search: (prev) => ({
        ...prev,
        etapa: focusStage && isWorkspacePipelineStage(focusStage) ? focusStage : prev.etapa,
        atrasados: next ? "1" : undefined,
      }),
      resetScroll: false,
    });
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
  const [quickReturnTarget, setQuickReturnTarget] = useState<Atendimento | null>(null);
  const [query, setQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [scrollToStageToken, setScrollToStageToken] = useState(0);
  const [confirmedBeam, setConfirmedBeam] = useState<{ id: string; token: number } | null>(null);
  const [statusAnnouncement, setStatusAnnouncement] = useState("");

  useRegisterPageSearch({
    placeholder: "Buscar atendimento…",
    value: query,
    onChange: setQuery,
  });

  const [filters, setFilters] = useState<AtendimentoFiltersState>(() => ({
    ...defaultAtendimentoFilters,
    corretor: corretorId ?? "todos",
    periodo: periodo ?? "todos",
    periodoPersonalizado: attendanceDateRange(inicio, fim),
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
        inicio: next.periodo === "personalizado" ? next.periodoPersonalizado?.start : undefined,
        fim: next.periodo === "personalizado" ? next.periodoPersonalizado?.end : undefined,
        status: next.status === "todos" ? undefined : next.status,
      }),
      resetScroll: false,
    });
  };

  const [fallbackStage, setFallbackStage] = useState<PipelineStage>("primeiro_contato");
  const selectedStage = etapa ?? fallbackStage;
  const detailId = highlightId ?? null;
  const detailOrigin = useRef<string | null>(null);
  const detailNeighbors = useRef<string[]>([]);
  const detailWasOpen = useRef(false);
  const kanbanRailRef = useRef<HTMLDivElement | null>(null);
  const scrollPositions = useRef(new Map<string, { y: number; x: number }>());
  const overviewStage = useRef<PipelineStage | undefined>(undefined);
  const expandOrigin = useRef<HTMLElement | null>(null);
  const expandedStage = useRef<PipelineStage | undefined>(undefined);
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

  function rememberVisibleNeighbors(originId: string) {
    const buttons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[id^="atendimento-open-"]'),
    ).filter((el) => el.getClientRects().length > 0);
    const ids = buttons.map((el) => el.id.replace("atendimento-open-", ""));
    const idx = ids.indexOf(originId);
    if (idx === -1) {
      detailNeighbors.current = [];
      return;
    }
    detailNeighbors.current = [...ids.slice(idx + 1), ...ids.slice(0, idx).reverse()];
  }

  function setDetailId(id: string | null) {
    if (id) {
      detailOrigin.current = id;
      rememberVisibleNeighbors(id);
      scrollPositions.current.set(scrollScope.current, {
        y: operationalScrollY(),
        x: kanbanRailRef.current?.scrollLeft ?? 0,
      });
    }
    void navigate({
      to: ".",
      search: (prev) => ({ ...prev, id: id ?? undefined, contato: undefined }),
      replace: !id,
      resetScroll: false,
    });
  }

  function setSelectedStage(stage: PipelineStage) {
    if (!isWorkspacePipelineStage(stage)) return;
    setScrollToStageToken((n) => n + 1);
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
    if (workspace.kind !== "etapa") {
      overviewStage.current = selectedStage;
      expandedStage.current = stage;
      expandOrigin.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      scrollPositions.current.set(scrollScope.current, {
        y: operationalScrollY(),
        x: kanbanRailRef.current?.scrollLeft ?? 0,
      });
    }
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
    trackAtendimentos,
    trackCounts,
    dataUpdatedAt,
    brokers,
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
      periodoPersonalizado: attendanceDateRange(inicio, fim),
      status: status ?? "todos",
    }));
  }, [corretorId, periodo, inicio, fim, status]);

  // Base set after track, agency, global filters, search, and client cut (before overdueOnly toggle).
  const baseGrouped = useMemo(
    () => groupAttendancesByStage(baseFilteredAtendimentos, clienteIdFilter),
    [baseFilteredAtendimentos, clienteIdFilter],
  );
  const baseScopedAtendimentos = baseGrouped.base;
  const baseOverdueCount = useMemo(
    () => baseScopedAtendimentos.filter((item) => isAtendimentoOverdue(item)).length,
    [baseScopedAtendimentos],
  );

  // Final visible slice applying the optional 1-click "Retornos atrasados" filter.
  const displayedBase = useMemo(
    () =>
      overdueOnly
        ? baseScopedAtendimentos.filter((item) => isAtendimentoOverdue(item))
        : baseScopedAtendimentos,
    [baseScopedAtendimentos, overdueOnly],
  );
  const grouped = useMemo(() => groupAttendancesByStage(displayedBase), [displayedBase]);
  const filteredAtendimentos = grouped.base;
  const composition = useMemo(
    () => computePortfolioComposition(filteredAtendimentos),
    [filteredAtendimentos],
  );

  const activeFilterChips = useMemo(
    () => getActiveAtendimentoFilterChips(filters, brokers),
    [filters, brokers],
  );

  const portfolio = useMemo(
    () => computePortfolioComposition(trackAtendimentos),
    [trackAtendimentos],
  );
  const countsReady = isReady || dataUpdatedAt > 0;
  const columnPositions = useRef(new Map<string, { top: number; limit: number }>());
  const columnScope = JSON.stringify([
    session?.id,
    track,
    agency,
    clienteIdFilter,
    filters,
    query,
    overdueOnly,
  ]);
  const scrollKey = JSON.stringify([
    overdueOnly,
    session?.id,
    track,
    agency,
    clienteIdFilter,
    workspace.kind,
    workspace.kind === "etapa" || (!desktop && workspace.kind === "funil") ? selectedStage : null,
  ]);

  useEffect(() => {
    const remember = () => {
      scrollPositions.current.set(scrollScope.current, {
        y: operationalScrollY(),
        x: kanbanRailRef.current?.scrollLeft ?? 0,
      });
      if (scrollPositions.current.size > 24) {
        scrollPositions.current.delete(scrollPositions.current.keys().next().value!);
      }
    };
    const scroller = operationalScroller();
    scroller.addEventListener("scroll", remember, { passive: true });
    return () => scroller.removeEventListener("scroll", remember);
  }, [desktop]);

  useEffect(() => {
    if (isLoading) return;
    scrollScope.current = scrollKey;
    const frame = window.requestAnimationFrame(() => {
      const heading =
        workspace.kind === "etapa" ? document.getElementById("atendimento-stage-title") : null;
      const saved = scrollPositions.current.get(scrollKey);
      if (heading) heading.focus({ preventScroll: true });
      if (workspace.kind !== "etapa" && expandedStage.current) {
        const origin = expandOrigin.current;
        const button = origin?.isConnected
          ? origin
          : document.querySelector<HTMLElement>('[data-expand="' + expandedStage.current + '"]');
        button?.focus({ preventScroll: true });
        expandedStage.current = undefined;
        expandOrigin.current = null;
      }
      operationalScroller().scrollTo({
        top:
          saved?.y ??
          (heading ? heading.getBoundingClientRect().top + operationalScrollY() - 112 : 0),
        behavior: "instant",
      });
      if (kanbanRailRef.current && saved?.x) {
        kanbanRailRef.current.scrollLeft = saved.x;
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [scrollKey, isLoading, workspace.kind]);

  useEffect(() => {
    if (detailWasOpen.current && !detailId && !editId) {
      const frame = window.requestAnimationFrame(() => restoreDetailFocusAndScroll());
      detailWasOpen.current = false;
      return () => window.cancelAnimationFrame(frame);
    }
    detailWasOpen.current = Boolean(detailId);
  }, [detailId, editId]);

  function restoreDetailFocusAndScroll() {
    const saved = scrollPositions.current.get(scrollScope.current);
    if (saved) {
      operationalScroller().scrollTo({ top: saved.y, behavior: "instant" });
      if (kanbanRailRef.current) kanbanRailRef.current.scrollLeft = saved.x;
    }
    const candidateIds = [
      ...(detailOrigin.current ? [detailOrigin.current] : []),
      ...detailNeighbors.current,
    ];
    for (const id of candidateIds) {
      const el = document.getElementById(`atendimento-open-${id}`);
      if (el && el.getClientRects().length > 0) {
        el.focus({ preventScroll: true });
        return;
      }
    }
    (
      document.getElementById("atendimento-stage-title") ??
      document.getElementById("attendance-page-title")
    )?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!confirmedBeam) return;
    const timer = window.setTimeout(() => setConfirmedBeam(null), 900);
    return () => window.clearTimeout(timer);
  }, [confirmedBeam]);

  function announceConfirmedTransition(id: string, stage: PipelineStage, customMessage?: string) {
    const message = customMessage ?? `Atendimento movido para ${pipelineStageLabel(stage)}.`;
    setStatusAnnouncement(message);
    toast.success(message);

    window.requestAnimationFrame(() => {
      const el =
        document.querySelector<HTMLElement>(`[data-attendance-card="${id}"]`) ??
        document.querySelector<HTMLElement>(`[data-attendance-row="${id}"]`);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const visibleInViewport =
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom > 0 &&
        rect.top < window.innerHeight &&
        rect.right > 0 &&
        rect.left < window.innerWidth;
      if (visibleInViewport) {
        setConfirmedBeam({ id, token: Date.now() });
      }
    });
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
      if (isLoading || !isReady) return;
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
    if (!etapa && !detailOrigin.current) setFallbackStage(target.pipelineStage);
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
    const card = Array.from(
      document.querySelectorAll<HTMLElement>("[data-attendance-card], [data-attendance-row]"),
    ).find(
      (element) =>
        (element.dataset.attendanceCard === id || element.dataset.attendanceRow === id) &&
        element.getClientRects().length,
    );
    if (
      origin instanceof HTMLElement &&
      origin.isConnected &&
      origin !== document.body &&
      !origin.matches(":disabled") &&
      origin.getClientRects().length
    ) {
      origin.focus({ preventScroll: true });
    } else {
      const heading =
        document.querySelector<HTMLElement>("[data-attendance-title]") ??
        document.getElementById(`atendimento-open-${id}`) ??
        card ??
        document.getElementById("atendimento-stage-title") ??
        document.getElementById("attendance-page-title");
      heading?.focus({ preventScroll: true });
    }
  }

  async function createAtendimento(input: AtendimentoCreateInput, submission?: ContactSubmission) {
    if (readOnly) throw new Error(READ_ONLY_MESSAGE);
    try {
      const visitRequested = requestsAttendanceVisit(input);
      const result = await addAtendimento(
        visitRequested ? attendanceBeforeVisit(input) : input,
        submission,
      );
      if (result.kind === "needs_review") return result;
      setOpen(false);
      if (result.kind !== "created" || result.replayed || !result.atendimento) return;
      const created = result.atendimento;
      if (visitRequested) {
        if (canSeeAttendanceHandoffMessage(session)) handoffAfterVisit.current = created;
        requestVisit(created.id);
      } else if (canSeeAttendanceHandoffMessage(session)) {
        setHandoffAtendimento(created);
      }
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
      const message =
        submission?.intent === "register"
          ? "Não foi possível confirmar o registro. O texto foi mantido. Tente novamente para conferir a gravação."
          : err instanceof Error
            ? err.message
            : "Erro ao salvar atendimento.";
      toast.error(message, { id: "atendimento-save-error", position: "top-center" });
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
        announceConfirmedTransition(
          atendimento.id,
          atendimento.pipelineStage,
          "Próximo retorno atualizado.",
        );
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
        announceConfirmedTransition(atendimento.id, "perdido", "Atendimento marcado como perdido.");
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
    const atendimento =
      atendimentos.find((item) => item.id === id) ??
      (deepLinkAtendimento?.id === id ? deepLinkAtendimento : null);
    if (!atendimento) throw new Error("Atendimento não encontrado.");
    if (stage === "em_espera") {
      await updateAtendimento({
        id,
        patch: { pipelineStage: "em_espera", status: "aguardando_retorno" },
      });
      announceConfirmedTransition(id, "em_espera", "Atendimento movido para a fila de espera.");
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
      announceConfirmedTransition(id, stage);
      return;
    }
    await transitionStage(id, stage);
    announceConfirmedTransition(id, stage);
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
      announceConfirmedTransition(
        atendimento.id,
        "proposta",
        "Proposta registrada no atendimento.",
      );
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
      announceConfirmedTransition(atendimento.id, "fechamento", "Atendimento fechado.");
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

  const agencyLabel =
    agency === "todas" ? "Todas as imobiliárias" : agency === "cordial" ? "Cordial" : "Morar";
  const scopeLabel = `${trackLabel(track)} · ${agencyLabel}${overdueOnly ? " · Somente atrasados" : ""}${clienteIdFilter ? " · Recorte por cliente" : ""}`;
  const hasAnyActiveFilter = activeFilterCount > 0;

  function clearAllFilters() {
    applyFilters(defaultAtendimentoFilters);
  }

  return (
    <AttendanceReadOnlyContext.Provider value={readOnly}>
      <div className="attendance-workspace att-page space-y-3">
        <span role="status" aria-live="polite" className="sr-only">
          {statusAnnouncement}
        </span>

        {/* Cabeçalho baixo e íntegro */}
        <header className="att-top space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="h-7 w-1 shrink-0 rounded-full bg-[var(--att-primary)]"
                />
                <h1
                  id="attendance-page-title"
                  tabIndex={-1}
                  className="font-display text-[22px] font-semibold leading-tight tracking-tight text-[var(--att-ink)] outline-none sm:text-[26px] lg:text-[28px]"
                >
                  Atendimentos
                </h1>
              </div>
              {workspace.kind !== "etapa" &&
                (countsReady ? (
                  <PortfolioCompositionPopover
                    className="att-composition"
                    composition={portfolio}
                    visible={filteredAtendimentos.length}
                  />
                ) : (
                  <span
                    className="att-composition op-skeleton"
                    aria-label="Carregando a carteira"
                  />
                ))}
              {agency !== "todas" && (
                <div className="att-brand">
                  <span
                    title={
                      countsReady
                        ? allAtendimentos.length -
                          atendimentos.length +
                          " atendimentos de outra imobiliária ocultos"
                        : undefined
                    }
                  >
                    <Info size={14} />
                    {agency === "cordial" ? "Cordial" : "Morar"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAgency("todas");
                      if (imobiliaria)
                        void navigate({
                          to: ".",
                          search: (prev) => ({ ...prev, imobiliaria: undefined }),
                          resetScroll: false,
                        });
                    }}
                  >
                    Mostrar todas
                  </button>
                </div>
              )}
            </div>

            <div className="att-creation flex shrink-0 flex-wrap items-center gap-2">
              {isAdmin && workspace.kind !== "etapa" ? (
                <button
                  type="button"
                  onClick={() => setHistoryOpen(true)}
                  aria-label="Histórico em PDF"
                  title="Gerar histórico em PDF"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] px-3 text-xs font-semibold text-[var(--att-ink)] transition-colors duration-150 hover:border-[var(--att-primary)] hover:text-[var(--att-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)]"
                >
                  <FileDown className="size-4 shrink-0" aria-hidden="true" />
                  <span>Histórico em PDF</span>
                </button>
              ) : null}

              {readOnly ? null : (
                <button
                  type="button"
                  onClick={() => setOpen(true)}
                  aria-label="Novo atendimento"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--att-copper)] px-4 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[var(--att-copper-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)] sm:text-sm"
                >
                  <Plus className="size-4 shrink-0" aria-hidden="true" />
                  <span>
                    Novo<span className="att-full-cta"> atendimento</span>
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Barra de controles coerente (quebra em grupos antes de cortar título ou trilha) */}
          {workspace.kind !== "etapa" ? (
            <div className="att-controls">
              <div className="flex flex-wrap items-center gap-2">
                <PipelineTrackSelector
                  value={track}
                  onChange={setTrack}
                  counts={trackCounts}
                  pending={!countsReady}
                />
                <button
                  type="button"
                  onClick={() => setOverdueOnly(!overdueOnly)}
                  aria-pressed={overdueOnly}
                  className="att-overdue"
                  disabled={!countsReady}
                  aria-label={
                    "Retornos atrasados" +
                    (countsReady ? " · " + baseOverdueCount : "") +
                    (overdueOnly ? " · Ver todos" : "")
                  }
                >
                  <Clock3 size={16} aria-hidden />
                  <span className="att-delay-label">Retornos atrasados</span>
                  <span className="att-delay-short" aria-hidden>
                    Atrasos
                  </span>
                  {countsReady ? (
                    <strong>{baseOverdueCount}</strong>
                  ) : (
                    <span className="op-skeleton" />
                  )}
                  {overdueOnly && (
                    <span className="att-clear">
                      Ver todos <X size={15} />
                    </span>
                  )}
                </button>
              </div>
              <div className="att-tools flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFiltersOpen((v) => !v)}
                  aria-expanded={filtersOpen}
                  className={cn(
                    "inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)]",
                    filtersOpen || activeFilterCount > 0
                      ? "border-[var(--att-primary)] bg-[var(--att-primary-soft)] text-[var(--att-primary)]"
                      : "border-[var(--att-border)] bg-[var(--att-surface-elevated)] text-[var(--att-ink)] hover:border-[var(--att-border-strong)]",
                  )}
                >
                  <SlidersHorizontal className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Filtros</span>
                  {activeFilterCount > 0 ? (
                    <span className="grid size-5 place-items-center rounded-full bg-[var(--att-primary)] font-display text-[11px] font-semibold tabular-nums text-white">
                      {activeFilterCount}
                    </span>
                  ) : null}
                </button>

                {/* Alternador Funil / Lista */}
                <div
                  role="group"
                  aria-label="Modo de visualização"
                  className="inline-flex items-center gap-0.5 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface-subtle)] p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={view === "kanban"}
                    onClick={() => setView("kanban")}
                    className={cn(
                      "inline-flex min-h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--att-primary)]",
                      view === "kanban"
                        ? "bg-[var(--att-primary)] text-white shadow-xs dark:text-[#0f1720]"
                        : "text-[var(--att-ink-secondary)] hover:text-[var(--att-ink)]",
                    )}
                  >
                    <LayoutGrid className="size-3.5" aria-hidden="true" />
                    Funil
                  </button>
                  <button
                    type="button"
                    aria-pressed={view === "list"}
                    onClick={() => setView("list")}
                    className={cn(
                      "inline-flex min-h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--att-primary)]",
                      view === "list"
                        ? "bg-[var(--att-primary)] text-white shadow-xs dark:text-[#0f1720]"
                        : "text-[var(--att-ink-secondary)] hover:text-[var(--att-ink)]",
                    )}
                  >
                    <List className="size-3.5" aria-hidden="true" />
                    Lista
                  </button>
                </div>

                {/* Acesso ao Resumo sob demanda */}
                <button
                  type="button"
                  aria-expanded={summaryOpen}
                  onClick={() => setSummaryOpen((v) => !v)}
                  className={cn(
                    "inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)]",
                    summaryOpen
                      ? "border-[var(--att-primary)] bg-[var(--att-primary-soft)] text-[var(--att-primary)]"
                      : "border-[var(--att-border)] bg-[var(--att-surface-elevated)] text-[var(--att-ink)] hover:border-[var(--att-border-strong)]",
                  )}
                >
                  <BarChart3 className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Resumo</span>
                </button>
              </div>
            </div>
          ) : null}
        </header>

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

        {/* Filtros adicionais. Atrasos são controlados no seletor da trilha. */}
        {hasAnyActiveFilter ? (
          <div
            aria-label="Filtros aplicados"
            className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface)] px-3 py-2 text-xs"
          >
            <span className="font-semibold text-[var(--att-ink-secondary)]">Filtros ativos:</span>
            {activeFilterChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--att-primary)]/25 bg-[var(--att-primary-soft)] px-2 py-0.5 font-semibold text-[var(--att-primary)]"
              >
                {chip.label}
                <button
                  type="button"
                  onClick={() =>
                    applyFilters({
                      ...filters,
                      [chip.key]: "todos",
                      ...(chip.key === "periodo" ? { periodoPersonalizado: undefined } : {}),
                    })
                  }
                  aria-label={`Remover filtro ${chip.label}`}
                  className="rounded p-0.5 hover:bg-black/5"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={clearAllFilters}
              className="ml-auto font-semibold text-[var(--att-primary)] underline underline-offset-2 hover:text-[var(--att-primary-hover)]"
            >
              Limpar todos
            </button>
          </div>
        ) : null}

        {searchOutsideScope.length > 0 && (
          <div className="space-y-1 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface)] px-3.5 py-2 text-xs text-[var(--att-ink)]">
            <p className="font-semibold">
              {searchOutsideScope.length} encontrado(s) fora desta aba ou filtro:
            </p>
            <ul className="space-y-1">
              {searchOutsideScope.slice(0, 6).map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    className="text-left font-medium text-[var(--att-primary)] underline underline-offset-2"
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
                          inicio: undefined,
                          fim: undefined,
                          status: undefined,
                          atrasados: undefined,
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

        {/* Erro de atualização mantendo dados já carregados */}
        {isError && filteredAtendimentos.length > 0 && workspace.kind !== "etapa" ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--att-danger-border)] bg-[var(--att-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--att-danger)]"
          >
            <span className="font-medium">
              Não foi possível atualizar os atendimentos. Os dados já carregados foram mantidos.
            </span>
            <button
              type="button"
              onClick={() => void refetch()}
              className="rounded-lg border border-[var(--att-danger-border)] bg-[var(--att-surface-elevated)] px-2.5 py-1 font-semibold text-[var(--att-danger)]"
            >
              Tentar novamente
            </button>
          </div>
        ) : null}

        {/* Navegação compacta por etapas + Resumo recolhível */}
        {countsReady ? (
          <AtendimentoSummaryCards
            composition={composition}
            selectedStage={selectedStage}
            onStageChange={setSelectedStage}
            onExpandStage={expandStage}
            showInsights={summaryOpen && workspace.kind !== "etapa"}
            canViewFinancialInsights={canViewFinancialInsights}
            isBoard={workspace.kind === "funil"}
          />
        ) : (
          isLoading && <div className="att-index op-skeleton" aria-hidden />
        )}

        {workspace.kind === "etapa" ? (
          <AtendimentoStageExpandedView
            key={`${workspace.stage}:${track}:${agency}`}
            stage={workspace.stage}
            atendimentos={grouped.byStage[workspace.stage]}
            context={scopeLabel}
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
            onQuickScheduleReturn={(a) => setQuickReturnTarget(a)}
            activeDetailId={detailId}
            confirmedBeamId={confirmedBeam?.id ?? null}
            onConfirmedBeamEnd={() => setConfirmedBeam(null)}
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
          <section className="space-y-2.5">
            {isLoading ? (
              <div role="status" className="att-skeleton">
                <span className="sr-only">Carregando atendimentos…</span>
                {[1, 2, 3, 4, 5].map((key) => (
                  <div key={key}>
                    <span />
                    <span />
                    <span />
                  </div>
                ))}
              </div>
            ) : isError && !filteredAtendimentos.length ? (
              <EmptyState
                title="Não foi possível carregar os atendimentos."
                description={error?.message ?? "Verifique sua conexão e tente novamente."}
                icon={<Inbox className="size-5" />}
                action={
                  <button
                    type="button"
                    onClick={() => void refetch()}
                    className="rounded-xl bg-[var(--att-primary)] px-4 py-2.5 text-xs font-semibold text-white"
                  >
                    Tentar novamente
                  </button>
                }
              />
            ) : filteredAtendimentos.length > 0 ? (
              view === "kanban" ? (
                <AtendimentoKanban
                  scope={columnScope}
                  positions={columnPositions}
                  atendimentos={filteredAtendimentos}
                  selectedStage={selectedStage}
                  onSelectedStageChange={setSelectedStage}
                  onExpandStage={expandStage}
                  highlightId={highlightId}
                  activeDetailId={detailId}
                  confirmedBeamId={confirmedBeam?.id ?? null}
                  onConfirmedBeamEnd={() => setConfirmedBeam(null)}
                  onOpenDetail={(a) => setDetailId(a.id)}
                  onStageChange={handleStageChange}
                  onAction={handleAction}
                  onQuickScheduleReturn={(a) => setQuickReturnTarget(a)}
                  brokerOptions={brokers}
                  scrollToStageToken={scrollToStageToken}
                  railRef={kanbanRailRef}
                />
              ) : (
                <AtendimentoListView
                  atendimentos={filteredAtendimentos}
                  scopeLabel={scopeLabel}
                  density={density}
                  onDensityChange={changeDensity}
                  highlightId={highlightId}
                  activeDetailId={detailId}
                  confirmedBeamId={confirmedBeam?.id ?? null}
                  onConfirmedBeamEnd={() => setConfirmedBeam(null)}
                  onOpenDetail={(a) => setDetailId(a.id)}
                  onStageChange={handleStageChange}
                  onQuickScheduleReturn={(a) => setQuickReturnTarget(a)}
                />
              )
            ) : hasAtendimentos ? (
              <EmptyState
                title={
                  overdueOnly
                    ? "Nenhum retorno atrasado neste recorte."
                    : "Nenhum atendimento encontrado com os filtros atuais."
                }
                description={
                  overdueOnly
                    ? "Todos os atendimentos visíveis estão com os prazos em dia ou sem atraso."
                    : "Ajuste a busca ou os filtros para ver outros registros."
                }
                icon={<Inbox className="size-5" />}
                action={
                  hasAnyActiveFilter ? (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] px-4 text-xs font-semibold text-[var(--att-ink)]"
                    >
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      Limpar filtros
                    </button>
                  ) : undefined
                }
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
                      className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[var(--att-copper)] px-4 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[var(--att-copper-hover)]"
                    >
                      <Plus className="size-4" aria-hidden="true" />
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
          contactEventId={contato}
          open={detailId !== null}
          onOpenChange={(o) => {
            if (!o) setDetailId(null);
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restoreDetailFocusAndScroll();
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

        {quickReturnTarget && !readOnly ? (
          <AtendimentoActionsDialog
            kind="criar-retorno"
            atendimento={quickReturnTarget}
            brokerOptions={brokers}
            open
            onOpenChange={(nextOpen) => {
              if (!nextOpen) setQuickReturnTarget(null);
            }}
            onSubmit={(payload) => handleAction(payload, quickReturnTarget)}
          />
        ) : null}

        {visitId && (
          <AtendimentoVisitDialog
            key={`${session?.id}:${visitId}`}
            id={visitId}
            onClose={closeVisit}
            onCloseAutoFocus={(event) => restoreVisitFocus(event, visitId)}
            onSaved={(updated) => {
              setDeepLinkAtendimento((current) =>
                current?.id === updated.id ? { ...current, ...updated } : current,
              );
              announceConfirmedTransition(
                updated.id,
                "visita",
                "Visita confirmada e vinculada ao atendimento.",
              );
            }}
          />
        )}

        {open && !readOnly && (
          <AtendimentoFormModal
            open={open}
            onOpenChange={setOpen}
            onSubmit={createAtendimento}
            brokerOptions={brokers}
            presetTrack={track}
            presetAgency={agency}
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
