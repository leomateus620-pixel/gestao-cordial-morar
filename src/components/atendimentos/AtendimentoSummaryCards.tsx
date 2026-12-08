import {
  AlertCircle,
  BadgeDollarSign,
  Home,
  Info,
  Maximize2,
  PauseCircle,
  ShoppingBag,
  TrendingUp,
  XCircle,
} from "lucide-react";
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
  className,
}: {
  composition: PortfolioComposition;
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
            ativos · {composition.total} total
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-72 rounded-2xl border-[var(--att-border)] bg-[var(--att-surface-elevated)] p-3.5 text-[var(--att-ink)] shadow-lg"
      >
        <p className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--att-ink-secondary)]">
          Composição do recorte atual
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
          <CompositionRow label="Total no recorte" value={composition.total} strong />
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
  overdueOnly = false,
  onToggleOverdueOnly,
}: {
  composition: PortfolioComposition;
  selectedStage: PipelineStage;
  onStageChange: (stage: PipelineStage) => void;
  onExpandStage: (stage: PipelineStage) => void;
  showInsights?: boolean;
  canViewFinancialInsights?: boolean;
  overdueOnly?: boolean;
  onToggleOverdueOnly?: () => void;
}) {
  const renderStageControl = (stage: PipelineStage, secondary = false) => {
    const ui = pipelineStageUi[stage];
    const active = selectedStage === stage;
    const count = composition.byStage[stage] ?? 0;
    const label = pipelineStageLabel(stage);
    const quantityLabel = `${count} atendimento${count === 1 ? "" : "s"}`;

    return (
      <div
        key={stage}
        className={cn(
          "inline-flex shrink-0 items-center rounded-xl border transition-colors duration-150",
          active
            ? "border-[var(--att-primary)] bg-[var(--att-primary-soft)] text-[var(--att-ink)]"
            : secondary
              ? "border-[var(--att-border)] bg-[var(--att-surface-subtle)]/75 text-[var(--att-ink-secondary)] hover:border-[var(--att-border-strong)] hover:bg-[var(--att-surface-elevated)] hover:text-[var(--att-ink)]"
              : "border-[var(--att-border)] bg-[var(--att-surface-elevated)] text-[var(--att-ink)] hover:border-[var(--att-border-strong)]",
        )}
      >
        <button
          type="button"
          onClick={() => onStageChange(stage)}
          aria-pressed={active}
          aria-label={`Selecionar ${label}, ${quantityLabel}`}
          className="inline-flex min-h-10 items-center gap-1 rounded-l-xl py-1 pl-2 pr-1.5 text-left text-[11.5px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--att-primary)] sm:min-h-8"
        >
          <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", ui.dot)} />
          <span className="whitespace-nowrap">{label}</span>
          <span
            className={cn(
              "ml-0.5 font-display text-xs font-semibold tabular-nums",
              active ? "text-[var(--att-primary)]" : "text-[var(--att-ink)]",
            )}
          >
            {count}
          </span>
        </button>
        <button
          type="button"
          onClick={() => onExpandStage(stage)}
          aria-label={`Expandir ${label}, ${quantityLabel}`}
          title={`Abrir visão expandida de ${label}`}
          className="grid h-10 w-8 shrink-0 place-items-center rounded-r-xl border-l border-[var(--att-border)]/70 text-[var(--att-ink-secondary)] transition-colors duration-150 hover:bg-[var(--att-primary-soft)] hover:text-[var(--att-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--att-primary)] sm:h-8 sm:w-6"
        >
          <Maximize2 className="size-3" aria-hidden="true" />
        </button>
      </div>
    );
  };

  return (
    <section className="space-y-2" aria-label="Resumo do funil">
      <div className="no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto py-0.5">
        {ACTIVE_PIPELINE_STAGES.map((stage) => renderStageControl(stage, false))}
        <span
          aria-hidden="true"
          className="mx-0.5 h-5 w-px shrink-0 bg-[var(--att-border-strong)]"
        />
        {SECONDARY_STAGES.map((stage) => renderStageControl(stage, true))}
      </div>

      {showInsights && (
        <div
          aria-label="Indicadores do resumo"
          className="rounded-2xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] p-3 shadow-xs transition-opacity duration-150"
        >
          <div
            className={cn(
              "grid grid-cols-2 gap-2.5 sm:grid-cols-3",
              canViewFinancialInsights ? "lg:grid-cols-5" : "lg:grid-cols-4",
            )}
          >
            <InsightMetric
              icon={ShoppingBag}
              label="Compra"
              value={composition.compra.toString()}
              basis="no recorte atual"
            />
            <InsightMetric
              icon={Home}
              label="Aluguel"
              value={composition.aluguel.toString()}
              basis="no recorte atual"
            />
            {canViewFinancialInsights ? (
              <InsightMetric
                icon={BadgeDollarSign}
                label="Orçamento médio informado"
                value={
                  composition.ticketMedio
                    ? formatCompactCurrency(composition.ticketMedio)
                    : "Não informado"
                }
                basis={
                  composition.budgetCount > 0
                    ? `média de ${composition.budgetCount} registro${composition.budgetCount === 1 ? "" : "s"} com faixa`
                    : "nenhum orçamento informado"
                }
              />
            ) : null}
            <InsightMetric
              icon={TrendingUp}
              label="Leads do mês"
              value={composition.leadsMes.toString()}
              basis="criados no mês corrente"
            />
            <button
              type="button"
              onClick={onToggleOverdueOnly}
              disabled={!onToggleOverdueOnly}
              aria-pressed={overdueOnly}
              className={cn(
                "flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)]",
                composition.overdue > 0 || overdueOnly
                  ? "border-[var(--att-danger-border)] bg-[var(--att-danger-bg)] text-[var(--att-danger)] hover:brightness-98"
                  : "border-[var(--att-border)] bg-[var(--att-surface)] text-[var(--att-ink)]",
              )}
            >
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-lg",
                  composition.overdue > 0 || overdueOnly
                    ? "bg-[var(--att-danger)]/12 text-[var(--att-danger)]"
                    : "bg-[var(--att-surface-subtle)] text-[var(--att-ink-secondary)]",
                )}
              >
                <AlertCircle className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-lg font-semibold leading-none tabular-nums">
                  {composition.overdue}
                </span>
                <span className="mt-1 block text-xs font-semibold">Retornos atrasados</span>
                <span className="mt-0.5 block text-[11px] opacity-85">
                  {overdueOnly
                    ? "Filtro ativo · clique para limpar"
                    : "etapas ativas com prazo vencido"}
                </span>
              </span>
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--att-border)] pt-2 text-xs text-[var(--att-ink-secondary)]">
            <span className="tabular-nums">
              <strong className="font-semibold text-[var(--att-ink)]">{composition.active}</strong>{" "}
              ativos no funil
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <XCircle className="size-3.5" aria-hidden="true" />
              {composition.perdido} perdido{composition.perdido === 1 ? "" : "s"}
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <PauseCircle className="size-3.5" aria-hidden="true" />
              {composition.emEspera} em fila de espera
            </span>
            <span className="tabular-nums">
              {composition.arquivado} arquivado{composition.arquivado === 1 ? "" : "s"}
            </span>
            <span className="tabular-nums">
              Total no recorte:{" "}
              <strong className="font-semibold text-[var(--att-ink)]">{composition.total}</strong>
            </span>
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

function InsightMetric({
  icon: Icon,
  label,
  value,
  basis,
}: {
  icon: typeof ShoppingBag;
  label: string;
  value: string;
  basis: string;
}) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface)] p-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--att-primary-soft)] text-[var(--att-primary)]">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="truncate font-display text-lg font-semibold leading-none tabular-nums text-[var(--att-ink)]">
          {value}
        </p>
        <p className="mt-1 text-xs font-semibold text-[var(--att-ink)]">{label}</p>
        <p className="mt-0.5 text-[11px] text-[var(--att-ink-secondary)]">{basis}</p>
      </div>
    </div>
  );
}
