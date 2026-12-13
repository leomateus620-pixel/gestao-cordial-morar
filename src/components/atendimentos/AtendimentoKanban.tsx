import { Fragment, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Archive, ArrowLeft } from "lucide-react";
import { useStageDrag } from "./useStageDrag";
import { StageHeading, StageIcon } from "./StageHeading";
import { selectStageAttendances } from "@/lib/atendimentos/stage-workspace";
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
  scope: string;
  positions: Memory;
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
      <Board {...props} grouped={grouped} desktop={isDesktop} />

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
          <p className="flex items-center gap-2 text-sm font-semibold text-[var(--att-ink-secondary)]">
            <StageIcon stage="perdido" />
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
            <StageIcon stage="em_espera" />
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
  for (const [key, stage] of map) map.set(key, selectStageAttendances(stage, "", "retorno"));
  return map;
}

type Position = { top: number; limit: number };
type Memory = React.MutableRefObject<Map<string, Position>>;
function Board({
  grouped,
  selectedStage,
  scrollToStageToken,
  railRef: externalRailRef,
  positions,
  scope,
  desktop,
  ...props
}: Props & {
  grouped: Map<PipelineStage, Atendimento[]>;
  desktop: boolean;
  positions: Memory;
  scope: string;
}) {
  const readOnly = useAttendanceReadOnly();
  const local = useRef<HTMLDivElement>(null);
  const rail = externalRailRef ?? local;
  const actions = useRef(props);
  useLayoutEffect(() => {
    actions.current = props;
  });
  // Dialog state changes should not invalidate every Radix menu in the board.
  const callbacks = useMemo(
    () => ({
      onOpenDetail: (item: Atendimento) => actions.current.onOpenDetail(item),
      onStageChange: (id: string, next: PipelineStage) => actions.current.onStageChange(id, next),
      onQuickScheduleReturn: (item: Atendimento) => actions.current.onQuickScheduleReturn?.(item),
      onConfirmedBeamEnd: () => actions.current.onConfirmedBeamEnd?.(),
    }),
    [],
  );
  const { bind, source, target, saving } = useStageDrag({
    rail,
    items: props.atendimentos,
    move: props.onStageChange,
    open: props.onOpenDetail,
  });
  const stages = desktop ? ACTIVE_PIPELINE_STAGES : [selectedStage];
  useLayoutEffect(() => {
    const board = rail.current;
    const el = board?.querySelector<HTMLElement>('[data-drop-stage="' + selectedStage + '"]');
    if (!board || !el || !desktop) return;
    const left = el.offsetLeft;
    if (
      left < board.scrollLeft ||
      left + el.offsetWidth > board.scrollLeft + board.clientWidth + 1
    ) {
      board.scrollTo({
        left,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    }
  }, [selectedStage, scrollToStageToken, desktop, rail]);
  return (
    <div
      ref={rail}
      className="att-board attendance-kanban-rail"
      data-desktop={desktop}
      {...(desktop && !readOnly ? bind : {})}
    >
      {stages.map((stage) => {
        const items = grouped.get(stage) ?? [];
        return (
          <Column
            key={stage}
            stage={stage}
            items={items}
            {...props}
            memory={positions}
            positionId={scope + stage}
            selected={selectedStage === stage}
            drop={
              target === stage ? props.atendimentos.find((item) => item.id === source) : undefined
            }
            source={source}
            saving={saving}
            canDrag={desktop && !readOnly}
            {...callbacks}
            onQuickScheduleReturn={props.onQuickScheduleReturn && callbacks.onQuickScheduleReturn}
          />
        );
      })}
    </div>
  );
}
function Column({
  stage,
  items,
  memory,
  positionId,
  selected,
  drop,
  source,
  saving,
  canDrag,
  ...props
}: Pick<
  Props,
  | "onOpenDetail"
  | "onStageChange"
  | "onExpandStage"
  | "activeDetailId"
  | "highlightId"
  | "confirmedBeamId"
  | "onConfirmedBeamEnd"
  | "onQuickScheduleReturn"
> & {
  stage: PipelineStage;
  items: Atendimento[];
  memory: Memory;
  positionId: string;
  selected: boolean;
  drop?: Atendimento;
  source: string | null;
  saving: string | null;
  canDrag: boolean;
}) {
  // Preserve mounted cards as search/overdue filters narrow the same column. The
  // page size and scroll offset belong to the filter, not to the React key.
  const [limits, setLimits] = useState(
    () => new Map(Array.from(memory.current, ([id, state]) => [id, state.limit] as const)),
  );
  const limit = limits.get(positionId) ?? INITIAL_COLUMN_PAGE;
  const resizePage = (size: number) =>
    setLimits((prev) => {
      const next = new Map(prev);
      next.set(positionId, size);
      if (next.size > 80) next.delete(next.keys().next().value!);
      return next;
    });
  const stack = useRef<HTMLDivElement>(null);
  const shown = visibleSliceCount(
    items,
    limit,
    props.highlightId ?? props.activeDetailId ?? props.confirmedBeamId,
  );
  const overdue = items.filter((item) => isAtendimentoOverdue(item)).length;
  const missing = items.filter((item) => !item.proximoRetorno && !item.visita).length;
  const index = drop
    ? selectStageAttendances(
        [...items, { ...drop, pipelineStage: stage }],
        "",
        "retorno",
      ).findIndex((item) => item.id === drop.id)
    : -1;
  const hint = drop && (
    <div className="att-drop" role="status">
      {stage === "visita"
        ? "Solte para agendar a visita"
        : stage === "fechamento"
          ? "Solte para revisar o fechamento"
          : pipelineStageLabel(stage) + " · posição " + (index + 1) + " por retorno"}
    </div>
  );
  useLayoutEffect(() => {
    const node = stack.current;
    if (!node) return;
    const positions = memory.current;
    node.scrollTop = positions.get(positionId)?.top ?? 0;
    const remember = () => {
      positions.set(positionId, { top: node.scrollTop, limit });
      if (positions.size > 80) positions.delete(positions.keys().next().value!);
    };
    remember();
    node.addEventListener("scroll", remember, { passive: true });
    return () => node.removeEventListener("scroll", remember);
  }, [memory, positionId, limit]);
  return (
    <section
      data-drop-stage={stage}
      data-selected={selected}
      aria-labelledby={"stage-" + stage}
      data-drop={!!drop}
      style={{ "--stage": pipelineStageUi[stage].ink } as React.CSSProperties}
      className="att-column"
    >
      <StageHeading
        stage={stage}
        count={items.length}
        overdue={overdue}
        missing={missing}
        dropLabel={
          drop
            ? stage === "visita"
              ? "Agendar para mover"
              : stage === "fechamento"
                ? "Revisar na ficha"
                : "Destino · posição " + (index + 1)
            : undefined
        }
        onExpand={props.onExpandStage}
      />
      <div ref={stack} className="att-stack">
        {items.slice(0, shown).map((item, i) => (
          <Fragment key={item.id}>
            {i === index && hint}
            <AtendimentoCard
              atendimento={item}
              onOpen={props.onOpenDetail}
              onStageChange={props.onStageChange}
              onQuickScheduleReturn={props.onQuickScheduleReturn}
              isOriginActive={props.activeDetailId === item.id || source === item.id}
              showConfirmBeam={props.confirmedBeamId === item.id}
              onConfirmBeamEnd={props.onConfirmedBeamEnd}
              canDrag={canDrag}
              savingMove={saving === item.id}
            />
          </Fragment>
        ))}
        {index >= shown && hint}
        {items.length === 0 && <p className="att-empty">Nenhum atendimento nesta etapa</p>}
        {shown < items.length && (
          <LoadMoreBar
            shown={shown}
            total={items.length}
            onMore={() => resizePage(limit + COLUMN_PAGE_STEP)}
            onAll={() => resizePage(items.length)}
          />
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
