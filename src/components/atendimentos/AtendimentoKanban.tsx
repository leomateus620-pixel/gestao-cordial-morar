import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  GripVertical,
  Maximize2,
  PauseCircle,
} from "lucide-react";
import { AtendimentoCard } from "@/components/atendimentos/AtendimentoCard";
import { useAttendanceReadOnly } from "./attendance-read-only";
import type { AtendimentoActionPayload } from "@/components/atendimentos/AtendimentoActionsDialog";
import { pipelineStageUi } from "@/components/atendimentos/pipeline-ui";
import { useIsDesktopViewport } from "@/lib/atendimentos/use-media-query";
import { isAtendimentoOverdue } from "@/services/atendimentos";
import {
  ACTIVE_PIPELINE_STAGES,
  WAITING_PIPELINE_STAGE,
  pipelineStageLabel,
  type Atendimento,
  type PipelineStage,
} from "@/types/atendimento";
import { cn } from "@/lib/utils";

const INITIAL_COLUMN_PAGE = 30;
const COLUMN_PAGE_STEP = 50;

type Props = {
  atendimentos: Atendimento[];
  selectedStage: PipelineStage;
  onSelectedStageChange: (stage: PipelineStage) => void;
  onExpandStage?: (stage: PipelineStage) => void;
  highlightId?: string;
  activeDetailId?: string | null;
  confirmedBeamId?: string | null;
  onConfirmedBeamEnd?: () => void;
  onOpenDetail: (atendimento: Atendimento) => void;
  onStageChange: (id: string, stage: PipelineStage) => Promise<void> | void;
  onAction: (payload: AtendimentoActionPayload, atendimento: Atendimento) => Promise<void> | void;
  onQuickScheduleReturn?: (atendimento: Atendimento) => void;
  brokerOptions?: Array<{ id: string; nome: string }>;
  scrollToStageToken?: number;
  railRef?: React.RefObject<HTMLDivElement | null>;
};

export function AtendimentoKanban(props: Props) {
  const isDesktop = useIsDesktopViewport();
  const [showArchived, setShowArchived] = useState(false);

  const grouped = useMemo(() => groupByStage(props.atendimentos), [props.atendimentos]);
  const lostItems = useMemo(
    () => props.atendimentos.filter((item) => item.pipelineStage === "perdido"),
    [props.atendimentos],
  );
  const waitingItems = useMemo(
    () => props.atendimentos.filter((item) => item.pipelineStage === WAITING_PIPELINE_STAGE),
    [props.atendimentos],
  );
  const archivedItems = useMemo(
    () => props.atendimentos.filter((item) => item.pipelineStage === "arquivado"),
    [props.atendimentos],
  );
  const activeItemCount = useMemo(
    () =>
      props.atendimentos.filter((item) => ACTIVE_PIPELINE_STAGES.includes(item.pipelineStage))
        .length,
    [props.atendimentos],
  );

  if (props.selectedStage === "perdido") {
    return <LostBoard {...props} items={lostItems} />;
  }

  if (props.selectedStage === WAITING_PIPELINE_STAGE) {
    return <WaitingBoard {...props} items={waitingItems} />;
  }

  return (
    <div className="space-y-4">
      {isDesktop ? (
        <KanbanDesktop {...props} grouped={grouped} />
      ) : (
        <StageListMobile {...props} grouped={grouped} />
      )}

      {archivedItems.length > 0 && (activeItemCount === 0 || showArchived) ? (
        <TerminalResults {...props} items={archivedItems} />
      ) : archivedItems.length > 0 ? (
        <div className="flex items-center justify-between rounded-xl border border-[var(--att-border)] bg-[var(--att-surface)] px-3.5 py-2.5 text-xs text-[var(--att-ink-secondary)]">
          <span className="inline-flex items-center gap-2">
            <Archive className="size-3.5" aria-hidden="true" />
            <span className="tabular-nums">
              {archivedItems.length} atendimento{archivedItems.length === 1 ? "" : "s"} arquivado
              {archivedItems.length === 1 ? "" : "s"} fora do funil ativo.
            </span>
          </span>
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className="font-semibold text-[var(--att-primary)] underline underline-offset-2 hover:text-[var(--att-primary-hover)]"
          >
            Exibir arquivados
          </button>
        </div>
      ) : null}
    </div>
  );
}

function visibleSliceCount(
  items: readonly Atendimento[],
  baseLimit: number,
  pinnedId?: string | null,
) {
  if (items.length <= baseLimit) return items.length;
  if (!pinnedId) return baseLimit;
  const idx = items.findIndex((item) => item.id === pinnedId);
  if (idx >= baseLimit) return Math.min(items.length, idx + 10);
  return baseLimit;
}

function LostBoard({ items, onSelectedStageChange, ...props }: Props & { items: Atendimento[] }) {
  const [limit, setLimit] = useState(INITIAL_COLUMN_PAGE);
  const shown = visibleSliceCount(items, limit, props.highlightId ?? props.activeDetailId);
  const visibleItems = items.slice(0, shown);

  return (
    <section
      aria-labelledby="lost-board-heading"
      className="rounded-2xl border border-[var(--att-border)] bg-[var(--att-surface)] p-4"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--att-border)] pb-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--att-ink-secondary)]">
            Fora do funil ativo
          </p>
          <h3
            id="lost-board-heading"
            className="mt-0.5 font-display text-lg font-semibold tabular-nums text-[var(--att-ink)]"
          >
            Perdidos ({items.length})
          </h3>
          <p className="mt-0.5 text-xs text-[var(--att-ink-secondary)]">
            Consulte os motivos de perda e reabra para uma etapa ativa quando houver retomada.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectedStageChange("primeiro_contato")}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] px-3 text-xs font-semibold text-[var(--att-ink)] transition-colors duration-150 hover:border-[var(--att-primary)] hover:text-[var(--att-primary)]"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Voltar ao funil
        </button>
      </header>
      {visibleItems.length > 0 ? (
        <>
          <div className="mt-3 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {visibleItems.map((atendimento) => (
              <AtendimentoCard
                key={atendimento.id}
                atendimento={atendimento}
                onOpen={props.onOpenDetail}
                onStageChange={props.onStageChange}
                onAction={props.onAction}
                onQuickScheduleReturn={props.onQuickScheduleReturn}
                brokerOptions={props.brokerOptions}
                isOriginActive={props.activeDetailId === atendimento.id}
                showConfirmBeam={props.confirmedBeamId === atendimento.id}
                onConfirmBeamEnd={props.onConfirmedBeamEnd}
              />
            ))}
          </div>
          {shown < items.length ? (
            <LoadMoreBar
              shown={shown}
              total={items.length}
              onMore={() => setLimit((c) => c + COLUMN_PAGE_STEP)}
              onAll={() => setLimit(items.length)}
            />
          ) : null}
        </>
      ) : (
        <div className="mt-3 rounded-xl border border-dashed border-[var(--att-border-strong)] bg-[var(--att-surface-elevated)] px-5 py-10 text-center">
          <p className="text-sm font-semibold text-[var(--att-ink)]">Nenhum atendimento perdido</p>
          <p className="mt-1 text-xs text-[var(--att-ink-secondary)]">
            Os atendimentos marcados como perdidos aparecerão aqui.
          </p>
        </div>
      )}
    </section>
  );
}

function WaitingBoard({
  items,
  onSelectedStageChange,
  ...props
}: Props & { items: Atendimento[] }) {
  const [limit, setLimit] = useState(INITIAL_COLUMN_PAGE);
  const shown = visibleSliceCount(items, limit, props.highlightId ?? props.activeDetailId);
  const visibleItems = items.slice(0, shown);

  return (
    <section
      aria-labelledby="waiting-board-heading"
      className="rounded-2xl border border-[var(--att-border)] bg-[var(--att-surface)] p-4"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--att-border)] pb-3">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--att-ink-secondary)]">
            <PauseCircle className="size-3.5" aria-hidden="true" />
            Fora do funil ativo
          </p>
          <h3
            id="waiting-board-heading"
            className="mt-0.5 font-display text-lg font-semibold tabular-nums text-[var(--att-ink)]"
          >
            Fila de espera ({items.length})
          </h3>
          <p className="mt-0.5 text-xs text-[var(--att-ink-secondary)]">
            Atendimentos pausados. Use o menu de ações para retomar em uma etapa ativa.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectedStageChange("primeiro_contato")}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] px-3 text-xs font-semibold text-[var(--att-ink)] transition-colors duration-150 hover:border-[var(--att-primary)] hover:text-[var(--att-primary)]"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Voltar ao funil
        </button>
      </header>
      {visibleItems.length > 0 ? (
        <>
          <div className="mt-3 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {visibleItems.map((atendimento) => (
              <AtendimentoCard
                key={atendimento.id}
                atendimento={atendimento}
                onOpen={props.onOpenDetail}
                onStageChange={props.onStageChange}
                onAction={props.onAction}
                onQuickScheduleReturn={props.onQuickScheduleReturn}
                brokerOptions={props.brokerOptions}
                isOriginActive={props.activeDetailId === atendimento.id}
                showConfirmBeam={props.confirmedBeamId === atendimento.id}
                onConfirmBeamEnd={props.onConfirmedBeamEnd}
              />
            ))}
          </div>
          {shown < items.length ? (
            <LoadMoreBar
              shown={shown}
              total={items.length}
              onMore={() => setLimit((c) => c + COLUMN_PAGE_STEP)}
              onAll={() => setLimit(items.length)}
            />
          ) : null}
        </>
      ) : (
        <div className="mt-3 rounded-xl border border-dashed border-[var(--att-border-strong)] bg-[var(--att-surface-elevated)] px-5 py-10 text-center">
          <p className="text-sm font-semibold text-[var(--att-ink)]">Fila de espera vazia</p>
          <p className="mt-1 text-xs text-[var(--att-ink-secondary)]">
            Os atendimentos colocados em espera aparecerão aqui.
          </p>
        </div>
      )}
    </section>
  );
}

function groupByStage(items: Atendimento[]) {
  const map = new Map<PipelineStage, Atendimento[]>(
    ACTIVE_PIPELINE_STAGES.map((stage) => [stage, []]),
  );
  for (const atendimento of items) {
    const current = map.get(atendimento.pipelineStage);
    if (current) current.push(atendimento);
  }
  return map;
}

function KanbanDesktop({
  grouped,
  selectedStage,
  scrollToStageToken,
  railRef: externalRailRef,
  ...props
}: Props & { grouped: Map<PipelineStage, Atendimento[]> }) {
  const readOnly = useAttendanceReadOnly();
  const internalRailRef = useRef<HTMLDivElement>(null);
  const railRef = externalRailRef ?? internalRailRef;
  const columnRefs = useRef<Partial<Record<PipelineStage, HTMLElement | null>>>({});
  const dragged = useRef<{ id: string; x: number; y: number } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [visitDropActive, setVisitDropActive] = useState(false);
  const [columnLimits, setColumnLimits] = useState<Partial<Record<PipelineStage, number>>>({});
  const [railState, setRailState] = useState({
    canLeft: false,
    canRight: false,
    hiddenLeft: 0,
    hiddenRight: 0,
  });

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const updateRail = () => {
      const canLeft = rail.scrollLeft > 8;
      const canRight = rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 8;
      const railRect = rail.getBoundingClientRect();
      let hiddenLeft = 0;
      let hiddenRight = 0;
      for (const stage of ACTIVE_PIPELINE_STAGES) {
        const el = columnRefs.current[stage];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.right <= railRect.left + 24) hiddenLeft += 1;
        else if (rect.left >= railRect.right - 24) hiddenRight += 1;
      }
      setRailState((prev) =>
        prev.canLeft === canLeft &&
        prev.canRight === canRight &&
        prev.hiddenLeft === hiddenLeft &&
        prev.hiddenRight === hiddenRight
          ? prev
          : { canLeft, canRight, hiddenLeft, hiddenRight },
      );
    };
    updateRail();
    rail.addEventListener("scroll", updateRail, { passive: true });
    const observer = new ResizeObserver(updateRail);
    observer.observe(rail);
    return () => {
      rail.removeEventListener("scroll", updateRail);
      observer.disconnect();
    };
  }, [railRef, grouped]);

  useEffect(() => {
    if (!scrollToStageToken) return;
    const target = columnRefs.current[selectedStage];
    const rail = railRef.current;
    if (!target || !rail) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      inline: "nearest",
      block: "nearest",
    });
  }, [selectedStage, scrollToStageToken, railRef]);

  function scrollRailBy(direction: -1 | 1) {
    const rail = railRef.current;
    if (!rail) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    rail.scrollBy({
      left: direction * 324,
      behavior: reduced ? "auto" : "smooth",
    });
  }

  function isVisitDrop(event: PointerEvent<HTMLElement>) {
    const origin = dragged.current;
    if (!origin || Math.hypot(event.clientX - origin.x, event.clientY - origin.y) <= 8)
      return false;
    return Boolean(
      document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-visit-drop-zone]"),
    );
  }

  function clearDrag() {
    dragged.current = null;
    setDraggingId(null);
    setVisitDropActive(false);
  }

  const hasOverflow = railState.canLeft || railState.canRight;

  return (
    <div className="space-y-2">
      {hasOverflow || draggingId ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs text-[var(--att-ink-secondary)]">
          {draggingId ? (
            <span className="font-semibold text-[var(--att-primary)]">
              Solte na coluna Visita para abrir o agendamento oficial na Agenda.
            </span>
          ) : (
            <span className="tabular-nums">
              {railState.hiddenLeft > 0
                ? `${railState.hiddenLeft} etapa${railState.hiddenLeft === 1 ? "" : "s"} à esquerda`
                : null}
              {railState.hiddenLeft > 0 && railState.hiddenRight > 0 ? " · " : null}
              {railState.hiddenRight > 0
                ? `${railState.hiddenRight} etapa${railState.hiddenRight === 1 ? "" : "s"} fora do enquadramento à direita`
                : null}
            </span>
          )}
          {hasOverflow ? (
            <div className="ml-auto inline-flex items-center gap-1">
              <button
                type="button"
                disabled={!railState.canLeft}
                onClick={() => scrollRailBy(-1)}
                aria-label="Rolar funil para a esquerda"
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--att-border)] bg-[var(--att-surface-elevated)] px-2 text-xs font-semibold text-[var(--att-ink)] transition-colors duration-150 hover:border-[var(--att-primary)] hover:text-[var(--att-primary)] disabled:opacity-40"
              >
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                Anterior
              </button>
              <button
                type="button"
                disabled={!railState.canRight}
                onClick={() => scrollRailBy(1)}
                aria-label="Rolar funil para a direita"
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--att-border)] bg-[var(--att-surface-elevated)] px-2 text-xs font-semibold text-[var(--att-ink)] transition-colors duration-150 hover:border-[var(--att-primary)] hover:text-[var(--att-primary)] disabled:opacity-40"
              >
                Próximas
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div
        ref={railRef}
        className="attendance-kanban-rail overflow-x-auto pb-3"
        aria-label="Quadro de etapas do funil"
      >
        <div className="flex min-w-max items-start gap-3 2xl:grid 2xl:min-w-0 2xl:grid-cols-5">
          {ACTIVE_PIPELINE_STAGES.map((stage) => {
            const items = grouped.get(stage) ?? [];
            const overdue = items.filter((item) => isAtendimentoOverdue(item)).length;
            const missingAction = items.filter(
              (item) => !item.proximoRetorno && !item.proximoPasso,
            ).length;
            const ui = pipelineStageUi[stage];
            const limit = columnLimits[stage] ?? INITIAL_COLUMN_PAGE;
            const shownCount = visibleSliceCount(
              items,
              limit,
              props.highlightId ?? props.activeDetailId,
            );
            const visibleItems = items.slice(0, shownCount);
            const isSelected = stage === selectedStage;

            return (
              <section
                key={stage}
                ref={(node) => {
                  columnRefs.current[stage] = node;
                }}
                className={cn(
                  "flex w-[304px] shrink-0 flex-col rounded-2xl border transition-colors duration-150 xl:w-[316px] 2xl:w-auto 2xl:min-w-0",
                  ui.column,
                  isSelected && "border-[var(--att-primary)]/45",
                  stage === "visita" &&
                    (visitDropActive
                      ? "border-[var(--att-primary)] ring-2 ring-[var(--att-primary)]"
                      : draggingId
                        ? "border-dashed border-[var(--att-primary)]/70"
                        : null),
                )}
                aria-labelledby={`stage-${stage}`}
                data-visit-drop-zone={stage === "visita" ? "" : undefined}
              >
                <header className="border-b border-[var(--att-border)] bg-[var(--att-surface)]/95 px-3 py-2.5 rounded-t-2xl">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={cn("size-2.5 shrink-0 rounded-full", ui.dot)}
                      />
                      <h3
                        id={`stage-${stage}`}
                        className="truncate text-sm font-semibold leading-5 text-[var(--att-ink)]"
                      >
                        {pipelineStageLabel(stage)}
                      </h3>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <span className="rounded-md bg-[var(--att-surface-elevated)] px-2 py-0.5 font-display text-xs font-semibold tabular-nums text-[var(--att-ink)] ring-1 ring-[var(--att-border)]">
                        {items.length}
                      </span>
                      {props.onExpandStage ? (
                        <button
                          type="button"
                          onClick={() => props.onExpandStage?.(stage)}
                          aria-label={`Expandir etapa ${pipelineStageLabel(stage)}`}
                          title={`Expandir ${pipelineStageLabel(stage)}`}
                          className="grid size-7 place-items-center rounded-lg text-[var(--att-ink-secondary)] transition-colors duration-150 hover:bg-[var(--att-primary-soft)] hover:text-[var(--att-primary)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--att-primary)]"
                        >
                          <Maximize2 className="size-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs tabular-nums text-[var(--att-ink-secondary)]">
                    {overdue > 0 ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--att-danger)]">
                        <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                        {overdue} atrasado{overdue === 1 ? "" : "s"}
                      </span>
                    ) : (
                      <span>Sem atrasos</span>
                    )}
                    {missingAction > 0 ? (
                      <span className="inline-flex items-center gap-1">
                        <CircleDot className="size-3 shrink-0" aria-hidden="true" />
                        {missingAction} sem próxima ação
                      </span>
                    ) : null}
                  </div>
                  {stage === "visita" && draggingId ? (
                    <p className="mt-2 rounded-lg bg-[var(--att-primary-soft)] px-2 py-1 text-xs font-semibold text-[var(--att-primary)]">
                      {visitDropActive
                        ? "Solte para abrir o agendamento de visita"
                        : "Arraste até aqui para agendar visita"}
                    </p>
                  ) : null}
                </header>

                <div className="space-y-2.5 p-2.5">
                  {visibleItems.length > 0 ? (
                    <>
                      {visibleItems.map((atendimento) => (
                        <AtendimentoCard
                          key={atendimento.id}
                          atendimento={atendimento}
                          onOpen={props.onOpenDetail}
                          onStageChange={props.onStageChange}
                          onAction={props.onAction}
                          onQuickScheduleReturn={props.onQuickScheduleReturn}
                          brokerOptions={props.brokerOptions}
                          isOriginActive={props.activeDetailId === atendimento.id}
                          showConfirmBeam={props.confirmedBeamId === atendimento.id}
                          onConfirmBeamEnd={props.onConfirmedBeamEnd}
                          dragHandle={
                            !readOnly && stage !== "visita" ? (
                              <span
                                title="Arrastar para Visita (abre agendamento)"
                                aria-hidden="true"
                                className="grid size-7 shrink-0 cursor-grab touch-none select-none place-items-center rounded-lg text-[var(--att-ink-secondary)] hover:bg-[var(--att-surface-subtle)] hover:text-[var(--att-ink)] active:cursor-grabbing"
                                onClick={(event) => event.stopPropagation()}
                                onPointerDown={(event) => {
                                  if (!event.isPrimary || event.button !== 0) return;
                                  event.currentTarget.setPointerCapture(event.pointerId);
                                  dragged.current = {
                                    id: atendimento.id,
                                    x: event.clientX,
                                    y: event.clientY,
                                  };
                                  setDraggingId(atendimento.id);
                                }}
                                onPointerMove={(event) => {
                                  if (dragged.current) {
                                    setVisitDropActive(Boolean(isVisitDrop(event)));
                                  }
                                }}
                                onPointerUp={(event) => {
                                  const id = dragged.current?.id;
                                  const drop = isVisitDrop(event);
                                  clearDrag();
                                  if (!readOnly && id && drop) {
                                    void props.onStageChange(id, "visita");
                                  }
                                }}
                                onPointerCancel={clearDrag}
                                onLostPointerCapture={clearDrag}
                              >
                                <GripVertical className="size-4" />
                              </span>
                            ) : undefined
                          }
                        />
                      ))}
                      {shownCount < items.length ? (
                        <LoadMoreBar
                          shown={shownCount}
                          total={items.length}
                          compact
                          onMore={() =>
                            setColumnLimits((prev) => ({
                              ...prev,
                              [stage]: (prev[stage] ?? INITIAL_COLUMN_PAGE) + COLUMN_PAGE_STEP,
                            }))
                          }
                          onAll={() =>
                            setColumnLimits((prev) => ({ ...prev, [stage]: items.length }))
                          }
                        />
                      ) : null}
                    </>
                  ) : (
                    <div className="grid min-h-28 place-items-center rounded-xl border border-dashed border-[var(--att-border-strong)] bg-[var(--att-surface)]/70 px-4 text-center">
                      <div>
                        <p className="text-xs font-semibold text-[var(--att-ink)]">
                          Nenhum atendimento
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--att-ink-secondary)]">
                          Os registros desta etapa aparecerão aqui.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function StageListMobile({
  grouped,
  selectedStage,
  onSelectedStageChange,
  ...props
}: Props & { grouped: Map<PipelineStage, Atendimento[]> }) {
  const effectiveStage = ACTIVE_PIPELINE_STAGES.includes(selectedStage)
    ? selectedStage
    : "primeiro_contato";
  const selectedItems = grouped.get(effectiveStage) ?? [];
  const ui = pipelineStageUi[effectiveStage];
  const overdue = selectedItems.filter((item) => isAtendimentoOverdue(item)).length;
  const missingAction = selectedItems.filter(
    (item) => !item.proximoRetorno && !item.proximoPasso,
  ).length;
  const [limit, setLimit] = useState(INITIAL_COLUMN_PAGE);
  const shown = visibleSliceCount(selectedItems, limit, props.highlightId ?? props.activeDetailId);
  const visibleItems = selectedItems.slice(0, shown);

  return (
    <section aria-labelledby="mobile-stage-heading" className="space-y-3">
      <div className="rounded-xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", ui.dot)} />
            <h3
              id="mobile-stage-heading"
              className="truncate font-display text-base font-semibold text-[var(--att-ink)]"
            >
              {pipelineStageLabel(effectiveStage)}
            </h3>
          </div>
          <span className="rounded-lg bg-[var(--att-surface-subtle)] px-2 py-0.5 font-display text-sm font-semibold tabular-nums text-[var(--att-ink)]">
            {selectedItems.length}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--att-ink-secondary)]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
            {overdue > 0 ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--att-danger)]">
                <AlertCircle className="size-3.5" aria-hidden="true" />
                {overdue} atrasado{overdue === 1 ? "" : "s"}
              </span>
            ) : (
              <span>Sem atrasos</span>
            )}
            {missingAction > 0 ? <span>{missingAction} sem próxima ação</span> : null}
          </div>
          <label className="inline-flex items-center gap-1.5">
            <span className="sr-only">Trocar etapa do funil</span>
            <select
              aria-label="Etapa exibida"
              value={effectiveStage}
              onChange={(event) => {
                setLimit(INITIAL_COLUMN_PAGE);
                onSelectedStageChange(event.target.value as PipelineStage);
              }}
              className="min-h-9 rounded-lg border border-[var(--att-border)] bg-[var(--att-surface)] px-2 text-xs font-semibold text-[var(--att-ink)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--att-primary)]"
            >
              {ACTIVE_PIPELINE_STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {pipelineStageLabel(stage)} ({grouped.get(stage)?.length ?? 0})
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="space-y-2.5">
        {visibleItems.length > 0 ? (
          <>
            {visibleItems.map((atendimento) => (
              <AtendimentoCard
                key={atendimento.id}
                atendimento={atendimento}
                onOpen={props.onOpenDetail}
                onStageChange={props.onStageChange}
                onAction={props.onAction}
                onQuickScheduleReturn={props.onQuickScheduleReturn}
                brokerOptions={props.brokerOptions}
                isOriginActive={props.activeDetailId === atendimento.id}
                showConfirmBeam={props.confirmedBeamId === atendimento.id}
                onConfirmBeamEnd={props.onConfirmedBeamEnd}
              />
            ))}
            {shown < selectedItems.length ? (
              <LoadMoreBar
                shown={shown}
                total={selectedItems.length}
                onMore={() => setLimit((c) => c + COLUMN_PAGE_STEP)}
                onAll={() => setLimit(selectedItems.length)}
              />
            ) : null}
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-[var(--att-border-strong)] bg-[var(--att-surface)] px-5 py-10 text-center">
            <p className="text-sm font-semibold text-[var(--att-ink)]">Etapa vazia</p>
            <p className="mt-1 text-xs text-[var(--att-ink-secondary)]">
              Selecione outra etapa ou mova um atendimento para cá.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function TerminalResults({ items, ...props }: Props & { items: Atendimento[] }) {
  return (
    <section
      aria-labelledby="archived-board-heading"
      className="rounded-2xl border border-[var(--att-border)] bg-[var(--att-surface)] p-4"
    >
      <header className="flex items-center justify-between gap-3 border-b border-[var(--att-border)] pb-3">
        <div>
          <h3
            id="archived-board-heading"
            className="font-display text-base font-semibold tabular-nums text-[var(--att-ink)]"
          >
            Arquivados ({items.length})
          </h3>
          <p className="mt-0.5 text-xs text-[var(--att-ink-secondary)]">
            Registros arquivados preservados fora do funil ativo.
          </p>
        </div>
      </header>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {items.map((atendimento) => (
          <AtendimentoCard
            key={atendimento.id}
            atendimento={atendimento}
            onOpen={props.onOpenDetail}
            onStageChange={props.onStageChange}
            onAction={props.onAction}
            onQuickScheduleReturn={props.onQuickScheduleReturn}
            brokerOptions={props.brokerOptions}
            showStageBadge
            isOriginActive={props.activeDetailId === atendimento.id}
            showConfirmBeam={props.confirmedBeamId === atendimento.id}
            onConfirmBeamEnd={props.onConfirmedBeamEnd}
          />
        ))}
      </div>
    </section>
  );
}

function LoadMoreBar({
  shown,
  total,
  compact = false,
  onMore,
  onAll,
}: {
  shown: number;
  total: number;
  compact?: boolean;
  onMore: () => void;
  onAll: () => void;
}) {
  const remaining = total - shown;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface)] text-xs text-[var(--att-ink-secondary)]",
        compact ? "px-2.5 py-2" : "mt-3 px-3 py-2.5",
      )}
    >
      <span className="tabular-nums">
        Mostrando {shown} de {total}
      </span>
      <div className="inline-flex items-center gap-2">
        <button
          type="button"
          onClick={onMore}
          className="font-semibold text-[var(--att-primary)] underline underline-offset-2 hover:text-[var(--att-primary-hover)]"
        >
          Mostrar +{Math.min(COLUMN_PAGE_STEP, remaining)}
        </button>
        {remaining > COLUMN_PAGE_STEP ? (
          <button
            type="button"
            onClick={onAll}
            className="font-medium text-[var(--att-ink-secondary)] underline underline-offset-2 hover:text-[var(--att-ink)]"
          >
            Todos
          </button>
        ) : null}
      </div>
    </div>
  );
}
