import { useLayoutEffect, useRef } from "react";
import { Info, Maximize2 } from "lucide-react";
import { StageIcon } from "./StageHeading";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { pipelineStageUi } from "@/components/atendimentos/pipeline-ui";
import { formatCompactCurrency } from "@/services/atendimentos";
import {
  ACTIVE_PIPELINE_STAGES,
  WAITING_PIPELINE_STAGE,
  pipelineStageLabel,
  type PipelineStage,
} from "@/types/atendimento";
import type { PortfolioComposition } from "@/lib/atendimentos/commitment";
import { cn } from "@/lib/utils";

const SECONDARY_STAGES: readonly PipelineStage[] = ["perdido", WAITING_PIPELINE_STAGE];

export function PortfolioCompositionPopover({
  composition,
  visible,
  className,
}: {
  composition: PortfolioComposition;
  visible?: number;
  className?: string;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Composição do total: ${composition.total} atendimentos`}
          className={cn(
            "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] px-2.5 text-xs font-medium text-[var(--att-ink-secondary)] transition-colors duration-150 hover:border-[var(--att-border-strong)] hover:text-[var(--att-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)] sm:min-h-8",
            className,
          )}
        >
          <Info className="size-3.5 text-[var(--att-primary)]" aria-hidden="true" />
          <span className="tabular-nums">
            <strong className="font-semibold text-[var(--att-ink)]">{composition.active}</strong>{" "}
            ativos · {composition.total} na carteira
            {visible !== undefined && visible !== composition.total
              ? " · " + visible + " no recorte"
              : ""}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="attendance-workspace w-72 rounded-2xl border-[var(--att-border)] bg-[var(--att-surface-elevated)] p-3.5 text-[var(--att-ink)] shadow-lg"
      >
        <p className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--att-ink-secondary)]">
          Carteira da trilha
        </p>
        <dl className="mt-2.5 space-y-1.5 text-xs">
          <CompositionRow label="Ativos nas 5 etapas" value={composition.active} strong />
          <CompositionRow label="Perdidos" value={composition.perdido} />
          <CompositionRow label="Fila de espera" value={composition.emEspera} />
          <CompositionRow
            label="Arquivados"
            value={composition.arquivado}
            note={composition.arquivado > 0 ? "fora do funil ativo" : undefined}
          />
          <div className="my-1.5 border-t border-[var(--att-border)]" />
          <CompositionRow label="Total na carteira" value={composition.total} strong />
          {visible !== undefined && <CompositionRow label="No recorte" value={visible} />}
          <CompositionRow label="Sem próxima ação (ativos)" value={composition.missingAction} />
        </dl>
      </PopoverContent>
    </Popover>
  );
}

export function AtendimentoSummaryCards({
  composition,
  selectedStage,
  onStageChange,
  onExpandStage,
  showInsights = false,
  canViewFinancialInsights = true,
  isBoard,
}: {
  composition: PortfolioComposition;
  selectedStage: PipelineStage;
  onStageChange: (stage: PipelineStage) => void;
  onExpandStage: (stage: PipelineStage) => void;
  showInsights?: boolean;
  canViewFinancialInsights?: boolean;
  isBoard?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const group = ref.current;
    const el = group?.querySelector<HTMLElement>("[data-current=true]");
    if (group && el && el.offsetWidth)
      group.scrollTo({
        left: el.offsetLeft - (group.clientWidth - el.offsetWidth) / 2,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
  }, [selectedStage, showInsights]);
  return (
    <section
      aria-label="Resumo do funil"
      className="att-stage-nav"
      data-board={Boolean(isBoard && ACTIVE_PIPELINE_STAGES.includes(selectedStage))}
    >
      {!showInsights && (
        <div ref={ref} className="att-index">
          {[...ACTIVE_PIPELINE_STAGES, ...SECONDARY_STAGES].map((stage) => {
            const { short, ink } = pipelineStageUi[stage],
              label = pipelineStageLabel(stage),
              count = composition.byStage[stage],
              active = stage === selectedStage;
            const quantity = count + (count === 1 ? " atendimento" : " atendimentos");
            return (
              <div
                key={stage}
                data-current={active}
                data-secondary={SECONDARY_STAGES.includes(stage)}
                style={{ "--stage": ink } as React.CSSProperties}
              >
                <button
                  type="button"
                  onClick={() => onStageChange(stage)}
                  aria-pressed={active}
                  title={label}
                  aria-label={"Selecionar " + label + ", " + quantity}
                >
                  <StageIcon stage={stage} size={16} />
                  <span>{short}</span>
                  <b>{count}</b>
                </button>
                <button
                  type="button"
                  data-expand={stage}
                  onClick={() => onExpandStage(stage)}
                  title={"Expandir " + label}
                  aria-label={"Expandir " + label + ", " + quantity}
                >
                  <Maximize2 size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {showInsights && (
        <div className="att-insights">
          <p>
            <strong>{composition.total} no recorte</strong> · {composition.active} ativos ·{" "}
            {composition.leadsMes} criados no mês · {composition.missingAction} sem próxima ação
            {canViewFinancialInsights &&
              composition.budgetCount > 0 &&
              " · Orçamento médio " +
                formatCompactCurrency(composition.ticketMedio) +
                " (" +
                composition.budgetCount +
                " informados)"}
          </p>
          <div>
            {[...ACTIVE_PIPELINE_STAGES, ...SECONDARY_STAGES].map((stage) => (
              <button
                type="button"
                key={stage}
                data-expand={stage}
                onClick={() => onExpandStage(stage)}
                aria-label={`Expandir ${pipelineStageLabel(stage)}, ${composition.byStage[stage]} atendimentos`}
              >
                <StageIcon stage={stage} />
                <span>{pipelineStageLabel(stage)}</span>
                <b>{composition.byStage[stage]}</b>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function CompositionRow({
  label,
  value,
  strong = false,
  note,
}: {
  label: string;
  value: number;
  strong?: boolean;
  note?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt
        className={cn(
          strong ? "font-semibold text-[var(--att-ink)]" : "text-[var(--att-ink-secondary)]",
        )}
      >
        {label}
        {note ? <span className="ml-1 text-[11px] opacity-80">({note})</span> : null}
      </dt>
      <dd className="font-display font-semibold tabular-nums text-[var(--att-ink)]">{value}</dd>
    </div>
  );
}
