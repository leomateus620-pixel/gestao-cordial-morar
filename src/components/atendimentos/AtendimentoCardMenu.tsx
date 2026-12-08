import { useRef, useState } from "react";
import {
  CalendarCheck2,
  CalendarClock,
  Check,
  ExternalLink,
  Loader2,
  MoreHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { pipelineStageUi } from "@/components/atendimentos/pipeline-ui";
import { useAttendanceReadOnly } from "@/components/atendimentos/attendance-read-only";
import { WORKSPACE_PIPELINE_STAGES } from "@/lib/atendimentos/stage-workspace";
import { cn } from "@/lib/utils";
import { pipelineStageLabel, type Atendimento, type PipelineStage } from "@/types/atendimento";

export function AtendimentoCardMenu({
  atendimento,
  onOpen,
  onStageChange,
  onQuickScheduleReturn,
  onBeforeMove,
  buttonClassName,
}: {
  atendimento: Atendimento;
  onOpen: (atendimento: Atendimento) => void;
  onStageChange: (id: string, stage: PipelineStage) => Promise<void> | void;
  onQuickScheduleReturn?: (atendimento: Atendimento) => void;
  onBeforeMove?: (menuElement: HTMLElement | null) => void;
  buttonClassName?: string;
}) {
  const readOnly = useAttendanceReadOnly();
  const [moving, setMoving] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const name = atendimento.clienteNome?.trim() || "Contato sem nome";

  if (readOnly) return null;

  async function moveTo(stage: PipelineStage) {
    if (readOnly || moving || stage === atendimento.pipelineStage) return;
    onBeforeMove?.(menuRef.current);
    setMoving(true);
    try {
      await onStageChange(atendimento.id, stage);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível mover o atendimento.");
    } finally {
      setMoving(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={moving}
          onClick={(event) => event.stopPropagation()}
          aria-label={`Ações para ${name}`}
          title="Ações e mover etapa"
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-lg text-[var(--att-ink-secondary)] transition-colors duration-150 hover:bg-[var(--att-surface-subtle)] hover:text-[var(--att-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)] disabled:opacity-50",
            buttonClassName,
          )}
        >
          {moving ? (
            <Loader2
              aria-hidden="true"
              className="size-4 animate-spin motion-reduce:animate-none"
            />
          ) : (
            <MoreHorizontal aria-hidden="true" className="size-4" />
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        ref={menuRef}
        align="end"
        onClick={(event) => event.stopPropagation()}
        className="w-60 rounded-xl border-[var(--att-border)] bg-[var(--att-surface-elevated)] text-[var(--att-ink)] shadow-lg"
      >
        <DropdownMenuLabel className="text-xs font-semibold text-[var(--att-ink-secondary)]">
          Ações rápidas
        </DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => onOpen(atendimento)} className="min-h-9 gap-2 text-xs">
          <ExternalLink className="size-3.5 text-[var(--att-primary)]" aria-hidden="true" />
          Abrir ficha completa
        </DropdownMenuItem>
        {onQuickScheduleReturn ? (
          <DropdownMenuItem
            onSelect={() => onQuickScheduleReturn(atendimento)}
            className="min-h-9 gap-2 text-xs"
          >
            <CalendarClock className="size-3.5 text-[var(--att-primary)]" aria-hidden="true" />
            Agendar próximo retorno
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          disabled={moving}
          onSelect={() => void moveTo("visita")}
          className="min-h-9 gap-2 text-xs"
        >
          <CalendarCheck2 className="size-3.5 text-[var(--att-primary)]" aria-hidden="true" />
          {atendimento.pipelineStage === "visita" ? "Regularizar / ver visita" : "Agendar visita"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs font-semibold text-[var(--att-ink-secondary)]">
          Mover para etapa
        </DropdownMenuLabel>
        {WORKSPACE_PIPELINE_STAGES.map((stage) => {
          const isCurrent = stage === atendimento.pipelineStage;
          return (
            <DropdownMenuItem
              key={stage}
              disabled={isCurrent || moving}
              onSelect={() => {
                if (stage === "perdido" || stage === "fechamento") {
                  onOpen(atendimento);
                } else {
                  void moveTo(stage);
                }
              }}
              className="min-h-9 gap-2 text-xs"
            >
              <span
                aria-hidden="true"
                className={cn("size-2 shrink-0 rounded-full", pipelineStageUi[stage].dot)}
              />
              <span className="truncate">
                {stage === "perdido" || stage === "fechamento"
                  ? `Gerenciar ${pipelineStageLabel(stage).toLowerCase()} na ficha`
                  : pipelineStageLabel(stage)}
              </span>
              {isCurrent ? <Check aria-hidden="true" className="ml-auto size-3.5" /> : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
