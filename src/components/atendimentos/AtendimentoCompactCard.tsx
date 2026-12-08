import { useEffect, useRef, useState } from "react";
import { useAttendanceReadOnly } from "./attendance-read-only";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowUpRight,
  CalendarCheck2,
  CalendarClock,
  Check,
  CircleDashed,
  History,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  PhoneOff,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { pipelineStageUi } from "@/components/atendimentos/pipeline-ui";
import { AtendimentoVisitStatus } from "./AtendimentoVisitStatus";
import {
  formatAttendanceInterestSummary,
  formatAttendanceNextCommitment,
  shouldShowVisitStatus,
} from "@/lib/atendimentos/commitment";
import { WORKSPACE_PIPELINE_STAGES } from "@/lib/atendimentos/stage-workspace";
import { cn } from "@/lib/utils";
import { formatDateTime, whatsappHref } from "@/services/atendimentos";
import {
  attendanceEventLabel,
  pipelineStageLabel,
  type Atendimento,
  type PipelineStage,
} from "@/types/atendimento";

export type AtendimentoCardDensity = "compacta" | "confortavel";

type Props = {
  atendimento: Atendimento;
  density?: AtendimentoCardDensity;
  onOpen: (atendimento: Atendimento) => void;
  onStageChange: (id: string, stage: PipelineStage) => Promise<void> | void;
  onQuickScheduleReturn?: (atendimento: Atendimento) => void;
  isOriginActive?: boolean;
  showConfirmBeam?: boolean;
  onConfirmBeamEnd?: () => void;
};

/** Presentation only: history and first-open registration belong to the existing drawer. */
export function AtendimentoCompactCard({
  atendimento,
  density = "compacta",
  onOpen,
  onStageChange,
  onQuickScheduleReturn,
  isOriginActive = false,
  showConfirmBeam = false,
  onConfirmBeamEnd,
}: Props) {
  const [moving, setMoving] = useState(false);
  const readOnly = useAttendanceReadOnly();
  const [moveError, setMoveError] = useState<string | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const moveFocusRef = useRef<{
    card: HTMLElement;
    grid: HTMLElement;
    menu: HTMLElement | null;
    neighbors: HTMLButtonElement[];
  } | null>(null);

  const name = atendimento.clienteNome?.trim() || "Contato sem nome";
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const whatsapp = whatsappHref(atendimento.telefone);
  const interest = formatAttendanceInterestSummary(atendimento);
  const commitment = formatAttendanceNextCommitment(atendimento);
  const showVisit = shouldShowVisitStatus(atendimento);
  const action = atendimento.ultimaAcao;
  const hasActionDate = Boolean(action?.em && Number.isFinite(new Date(action.em).getTime()));

  useEffect(
    () => () => {
      const origin = moveFocusRef.current;
      if (!origin) return;
      requestAnimationFrame(() => {
        if (origin.card.isConnected || !origin.grid.isConnected) return;
        const active = document.activeElement;
        if (
          active &&
          active !== document.body &&
          active.isConnected &&
          !origin.card.contains(active) &&
          !origin.menu?.contains(active)
        ) {
          return;
        }
        const target =
          origin.neighbors.find((button) => button.isConnected && !button.disabled) ??
          document.getElementById("atendimento-stage-title");
        target?.focus({ preventScroll: true });
      });
    },
    [],
  );

  async function moveTo(stage: PipelineStage) {
    if (readOnly || moving || stage === atendimento.pipelineStage) return;
    const card = cardRef.current;
    const grid = card?.parentElement;
    const active = document.activeElement;
    if (card && grid && (card.contains(active) || menuRef.current?.contains(active))) {
      const buttons = Array.from(
        grid.querySelectorAll<HTMLButtonElement>('[id^="atendimento-open-"]'),
      );
      const index = buttons.findIndex((button) => card.contains(button));
      moveFocusRef.current = {
        card,
        grid,
        menu: menuRef.current,
        neighbors: [...buttons.slice(index + 1), ...buttons.slice(0, index).reverse()],
      };
    }
    setMoving(true);
    setMoveError(null);
    try {
      await onStageChange(atendimento.id, stage);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Não foi possível mover este atendimento. Tente novamente.";
      setMoveError(message);
      toast.error(message);
    } finally {
      setMoving(false);
    }
  }

  return (
    <article
      ref={cardRef}
      data-attendance-card={atendimento.id}
      data-attendance-id={atendimento.id}
      data-origin-active={isOriginActive ? "true" : undefined}
      tabIndex={-1}
      aria-labelledby={`atendimento-name-${atendimento.id}`}
      aria-busy={moving || undefined}
      className={cn(
        "relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-l-[3px] bg-[var(--att-surface-elevated)] transition-[border-color,box-shadow,background-color] duration-150 motion-reduce:transition-none",
        isOriginActive
          ? "border-[var(--att-primary)] bg-[var(--att-primary-soft)]/55 ring-2 ring-[var(--att-primary)]/35"
          : "border-[var(--att-border)] hover:border-[var(--att-border-strong)]",
        pipelineStageUi[atendimento.pipelineStage].accent,
      )}
    >
      <div className={cn("flex flex-1 flex-col", density === "compacta" ? "p-3.5" : "p-4")}>
        <button
          id={`atendimento-open-${atendimento.id}`}
          type="button"
          onClick={() => onOpen(atendimento)}
          aria-label={`Ver atendimento de ${name}`}
          className="group flex w-full items-start gap-2.5 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--att-primary)] focus-visible:ring-offset-2"
        >
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--att-primary-soft)] font-display text-xs font-semibold text-[var(--att-primary)]"
          >
            {initials}
          </span>
          <span className="min-w-0 flex-1">
            <span
              id={`atendimento-name-${atendimento.id}`}
              className="block text-[15px] font-semibold leading-5 text-[var(--att-ink)] [overflow-wrap:anywhere] group-hover:text-[var(--att-primary)]"
            >
              {name}
            </span>
            <span
              title={interest}
              className="mt-0.5 line-clamp-2 text-[13px] leading-4.5 text-[var(--att-ink-secondary)] [overflow-wrap:anywhere]"
            >
              {interest}
            </span>
          </span>
          <ArrowUpRight
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-[var(--att-ink-secondary)] group-hover:text-[var(--att-primary)]"
          />
        </button>

        {/* Próxima ação e prazo em posição estável (prazo nunca truncado) */}
        <div
          className={cn(
            "rounded-xl border px-2.5 py-2 text-[13px] leading-4.5",
            density === "compacta" ? "mt-3" : "mt-4",
            commitment.urgency === "overdue"
              ? "border-[var(--att-danger-border)] bg-[var(--att-danger-bg)] text-[var(--att-danger)]"
              : commitment.urgency === "today"
                ? "border-[var(--att-primary)]/25 bg-[var(--att-primary-soft)] text-[var(--att-primary)]"
                : "border-[var(--att-border)] bg-[var(--att-surface)] text-[var(--att-ink)]",
          )}
        >
          {commitment.urgency === "overdue" ? (
            <div className="space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-bold">
                  <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
                  Atrasado
                </span>
                {commitment.deadlineLabel ? (
                  <span className="shrink-0 text-xs font-semibold tabular-nums">
                    {commitment.deadlineLabel}
                  </span>
                ) : null}
              </div>
              <p
                title={commitment.stepLabel ?? "Retorno pendente"}
                className="line-clamp-1 font-semibold [overflow-wrap:anywhere]"
              >
                {commitment.stepLabel ?? "Retorno pendente"}
              </p>
            </div>
          ) : commitment.urgency === "missing" ? (
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5 font-medium text-[var(--att-ink-secondary)]">
                <CircleDashed aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="truncate">{commitment.primaryText}</span>
              </span>
              {!readOnly && onQuickScheduleReturn ? (
                <button
                  type="button"
                  onClick={() => onQuickScheduleReturn(atendimento)}
                  className="shrink-0 text-xs font-semibold text-[var(--att-primary)] underline underline-offset-2"
                >
                  Definir
                </button>
              ) : null}
            </div>
          ) : (
            <div className="flex items-baseline justify-between gap-2">
              <span
                title={commitment.primaryText}
                className="flex min-w-0 items-center gap-1.5 font-semibold"
              >
                <CalendarClock
                  aria-hidden="true"
                  className="size-3.5 shrink-0 self-center opacity-80"
                />
                <span className="min-w-0 truncate">
                  {commitment.stepLabel ?? `Retorno ${commitment.deadlineLabel ?? ""}`}
                </span>
              </span>
              {commitment.stepLabel && commitment.deadlineLabel ? (
                <span className="shrink-0 text-xs font-semibold tabular-nums opacity-85">
                  {commitment.deadlineLabel}
                </span>
              ) : null}
            </div>
          )}
        </div>

        <div className="mt-2.5 flex items-center gap-2 text-[13px] text-[var(--att-ink-secondary)]">
          <UserRound aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="truncate font-medium text-[var(--att-ink)]">
            {atendimento.corretorNome?.trim() || "Sem corretor"}
          </span>
        </div>

        {showVisit ? (
          <div className="mt-2.5">
            <AtendimentoVisitStatus
              atendimento={atendimento}
              compact
              onSchedule={() => void onStageChange(atendimento.id, "visita")}
            />
          </div>
        ) : null}

        {action || (atendimento.pipelineStage === "perdido" && atendimento.motivoPerda?.trim()) ? (
          <div
            className={cn(
              "border-t border-[var(--att-border)]/75 pt-2.5",
              density === "compacta" ? "mt-3" : "mt-4",
            )}
          >
            {action ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs text-[var(--att-ink-secondary)]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--att-ink)]/85">
                    <History aria-hidden="true" className="size-3.5" />
                    {attendanceEventLabel(action.tipo)}
                  </span>
                  {hasActionDate ? (
                    <time dateTime={action.em} className="tabular-nums">
                      {formatDateTime(action.em)}
                    </time>
                  ) : null}
                </div>
                {action.descricao?.trim() &&
                action.descricao.trim() !== attendanceEventLabel(action.tipo) ? (
                  <p className="mt-1 line-clamp-2 text-[13px] leading-4.5 text-[var(--att-ink-secondary)] [overflow-wrap:anywhere]">
                    {action.descricao}
                  </p>
                ) : null}
              </>
            ) : null}
            {atendimento.pipelineStage === "perdido" && atendimento.motivoPerda?.trim() ? (
              <p className="mt-1.5 line-clamp-2 text-xs leading-4.5 text-[var(--att-ink-secondary)] [overflow-wrap:anywhere]">
                <strong className="font-semibold text-[var(--att-ink)]">Motivo da perda:</strong>{" "}
                {atendimento.motivoPerda}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <footer
        className={cn(
          "flex flex-wrap items-center gap-1.5 border-t border-[var(--att-border)]/75 bg-[var(--att-surface)]/70",
          density === "compacta" ? "px-3 py-2" : "px-3.5 py-2.5",
        )}
      >
        <Button
          type="button"
          variant="ghost"
          onClick={() => onOpen(atendimento)}
          className="mr-auto h-9 rounded-lg px-2 text-xs font-semibold text-[var(--att-primary)] hover:bg-[var(--att-primary-soft)] hover:text-[var(--att-primary)]"
          aria-label={`Ver histórico de ${name}`}
        >
          Abrir ficha
          <ArrowUpRight aria-hidden="true" className="size-3.5" />
        </Button>
        {whatsapp ? (
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Falar com ${name} no WhatsApp`}
            title="Falar no WhatsApp"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#267d53]/30 bg-[#eaf6ef] px-2.5 text-xs font-semibold text-[#175538] transition-colors duration-150 hover:bg-[#d8efe1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)] dark:border-[#5cc490]/30 dark:bg-[#267d53]/20 dark:text-[#b5ebd0]"
          >
            <MessageCircle aria-hidden="true" className="size-3.5" />
            WhatsApp
          </a>
        ) : (
          <span
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[var(--att-border)] bg-[var(--att-surface-subtle)] px-2 text-xs font-medium text-[var(--att-ink-secondary)]"
            title="Telefone ausente ou inválido para WhatsApp"
          >
            <PhoneOff aria-hidden="true" className="size-3" />
            Sem telefone
          </span>
        )}
        {readOnly ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={moving}
                className="size-9 rounded-lg text-[var(--att-ink-secondary)] hover:bg-[var(--att-surface-subtle)] hover:text-[var(--att-ink)]"
                aria-label={`Mover atendimento de ${name}`}
                title="Ações e mover para outra etapa"
              >
                {moving ? (
                  <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
                ) : (
                  <MoreHorizontal aria-hidden="true" />
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              ref={menuRef}
              align="end"
              className="w-60 rounded-xl border-[var(--att-border)] bg-[var(--att-surface-elevated)] text-[var(--att-ink)] shadow-lg"
            >
              {onQuickScheduleReturn ? (
                <>
                  <DropdownMenuItem
                    onSelect={() => onQuickScheduleReturn(atendimento)}
                    className="min-h-9 gap-2 text-xs"
                  >
                    <CalendarClock
                      className="size-3.5 text-[var(--att-primary)]"
                      aria-hidden="true"
                    />
                    Agendar próximo retorno
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => void moveTo("visita")}
                    className="min-h-9 gap-2 text-xs"
                  >
                    <CalendarCheck2
                      className="size-3.5 text-[var(--att-primary)]"
                      aria-hidden="true"
                    />
                    {atendimento.pipelineStage === "visita"
                      ? "Regularizar / ver visita"
                      : "Agendar visita"}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              ) : null}
              <DropdownMenuLabel className="text-xs font-semibold text-[var(--att-ink-secondary)]">
                Mover para outra etapa
              </DropdownMenuLabel>
              {WORKSPACE_PIPELINE_STAGES.map((stage) => (
                <DropdownMenuItem
                  key={stage}
                  disabled={stage === atendimento.pipelineStage}
                  onSelect={() => {
                    if (stage === "perdido" || stage === "fechamento") onOpen(atendimento);
                    else void moveTo(stage);
                  }}
                  className="min-h-9 gap-2 text-xs"
                >
                  <span
                    aria-hidden="true"
                    className={cn("size-2 shrink-0 rounded-full", pipelineStageUi[stage].dot)}
                  />
                  {stage === "perdido" || stage === "fechamento" ? (
                    <span>Gerenciar {pipelineStageLabel(stage).toLowerCase()} na ficha</span>
                  ) : (
                    pipelineStageLabel(stage)
                  )}
                  {stage === atendimento.pipelineStage ? (
                    <Check aria-hidden="true" className="ml-auto size-4" />
                  ) : null}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {moveError ? (
          <p
            role="alert"
            className="w-full px-1 pb-1 text-xs font-medium text-[var(--att-danger)] [overflow-wrap:anywhere]"
          >
            {moveError}
          </p>
        ) : null}
      </footer>

      {showConfirmBeam ? (
        <span
          className="attendance-confirm-beam"
          aria-hidden="true"
          onAnimationEnd={onConfirmBeamEnd}
        />
      ) : null}
    </article>
  );
}
