import { useEffect, useRef, type ReactNode } from "react";
import {
  AlertCircle,
  CalendarClock,
  CircleDashed,
  MessageCircle,
  PhoneOff,
  UserRound,
} from "lucide-react";
import { useAttendanceReadOnly } from "./attendance-read-only";
import { AtendimentoCardMenu } from "./AtendimentoCardMenu";
import { AtendimentoVisitStatus } from "./AtendimentoVisitStatus";
import type { AtendimentoActionPayload } from "@/components/atendimentos/AtendimentoActionsDialog";
import { pipelineStageUi } from "@/components/atendimentos/pipeline-ui";
import {
  formatAttendanceInterestSummary,
  formatAttendanceNextCommitment,
  shouldShowVisitStatus,
} from "@/lib/atendimentos/commitment";
import { whatsappHref } from "@/services/atendimentos";
import {
  attendanceEventLabel,
  pipelineStageLabel,
  type Atendimento,
  type PipelineStage,
} from "@/types/atendimento";
import { cn } from "@/lib/utils";

type Props = {
  atendimento: Atendimento;
  onOpen: (atendimento: Atendimento) => void;
  onStageChange: (id: string, stage: PipelineStage) => Promise<void> | void;
  onAction?: (payload: AtendimentoActionPayload, atendimento: Atendimento) => Promise<void> | void;
  onQuickScheduleReturn?: (atendimento: Atendimento) => void;
  brokerOptions?: Array<{ id: string; nome: string }>;
  dragHandle?: ReactNode;
  showStageBadge?: boolean;
  isOriginActive?: boolean;
  showConfirmBeam?: boolean;
  onConfirmBeamEnd?: () => void;
  compact?: boolean;
};

export function AtendimentoCard({
  atendimento,
  onOpen,
  onStageChange,
  onQuickScheduleReturn,
  dragHandle,
  showStageBadge = false,
  isOriginActive = false,
  showConfirmBeam = false,
  onConfirmBeamEnd,
  compact = true,
}: Props) {
  const readOnly = useAttendanceReadOnly();
  const cardRef = useRef<HTMLElement>(null);
  const moveFocusRef = useRef<{
    card: HTMLElement;
    container: HTMLElement;
    menu: HTMLElement | null;
    neighbors: HTMLButtonElement[];
  } | null>(null);

  const name = atendimento.clienteNome?.trim() || "Contato sem nome";
  const interest = formatAttendanceInterestSummary(atendimento);
  const commitment = formatAttendanceNextCommitment(atendimento);
  const whatsapp = whatsappHref(atendimento.telefone);
  const stageUi = pipelineStageUi[atendimento.pipelineStage];
  const isLost = atendimento.pipelineStage === "perdido";
  const showVisit = shouldShowVisitStatus(atendimento);
  const lastAction = atendimento.ultimaAcao;

  useEffect(
    () => () => {
      const origin = moveFocusRef.current;
      if (!origin) return;
      requestAnimationFrame(() => {
        if (origin.card.isConnected || !origin.container.isConnected) return;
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
          document.getElementById("atendimento-stage-title") ??
          document.getElementById("attendance-page-title");
        target?.focus({ preventScroll: true });
      });
    },
    [],
  );

  function captureMoveFocus(menu: HTMLElement | null) {
    const card = cardRef.current;
    const container = card?.parentElement;
    if (!card || !container) return;
    const buttons = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[id^="atendimento-open-"]'),
    );
    const index = buttons.findIndex((button) => card.contains(button));
    moveFocusRef.current = {
      card,
      container,
      menu,
      neighbors: [...buttons.slice(index + 1), ...buttons.slice(0, index).reverse()],
    };
  }

  return (
    <article
      ref={cardRef}
      id={`atendimento-${atendimento.id}`}
      data-attendance-card={atendimento.id}
      data-origin-active={isOriginActive ? "true" : undefined}
      aria-labelledby={`atendimento-name-${atendimento.id}`}
      className={cn(
        "group relative overflow-hidden rounded-xl border border-l-[3px] bg-[var(--att-surface-elevated)] transition-[border-color,box-shadow,background-color] duration-150",
        isOriginActive
          ? "border-[var(--att-primary)] bg-[var(--att-primary-soft)]/55 ring-2 ring-[var(--att-primary)]/35"
          : "border-[var(--att-border)] hover:border-[var(--att-border-strong)]",
        isLost ? "bg-[var(--att-surface)]" : null,
        stageUi.accent,
      )}
    >
      <div className={cn("space-y-2", compact ? "p-3" : "p-3.5")}>
        {/* Linha 1: Nome + acesso a ações */}
        <header className="flex items-start gap-1.5">
          <div className="min-w-0 flex-1">
            <button
              id={`atendimento-open-${atendimento.id}`}
              type="button"
              onClick={() => onOpen(atendimento)}
              aria-label={`Abrir atendimento de ${name}`}
              className="block w-full rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--att-primary)] focus-visible:ring-offset-2"
            >
              <h3
                id={`atendimento-name-${atendimento.id}`}
                title={name}
                className="line-clamp-2 text-[15px] font-semibold leading-5 tracking-[-0.01em] text-[var(--att-ink)] [overflow-wrap:anywhere] group-hover:text-[var(--att-primary)]"
              >
                {name}
              </h3>
            </button>
            {showStageBadge ? (
              <span
                className={cn(
                  "mt-1 inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold",
                  stageUi.badge,
                )}
              >
                <span aria-hidden="true" className={cn("size-1.5 rounded-full", stageUi.dot)} />
                {pipelineStageLabel(atendimento.pipelineStage)}
              </span>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            {dragHandle}
            <AtendimentoCardMenu
              atendimento={atendimento}
              onOpen={onOpen}
              onStageChange={onStageChange}
              onQuickScheduleReturn={onQuickScheduleReturn}
              onBeforeMove={captureMoveFocus}
            />
          </div>
        </header>

        {/* Linha 2: Resumo do interesse imobiliário */}
        <p
          title={interest}
          className="line-clamp-1 text-[13px] leading-[1.35] text-[var(--att-ink-secondary)] [overflow-wrap:anywhere]"
        >
          {interest}
        </p>

        {/* Linha 3: Próximo passo + prazo (mesma posição em todos os cartões; prazo sempre visível) */}
        <div
          className={cn(
            "rounded-lg border px-2.5 py-1.5 text-[13px] leading-[1.35]",
            commitment.urgency === "overdue"
              ? "border-[var(--att-danger-border)] bg-[var(--att-danger-bg)] text-[var(--att-danger)]"
              : commitment.urgency === "today"
                ? "border-[var(--att-primary)]/25 bg-[var(--att-primary-soft)] text-[var(--att-primary)]"
                : "border-[var(--att-border)]/80 bg-[var(--att-surface)] text-[var(--att-ink)]",
          )}
        >
          {commitment.urgency === "overdue" ? (
            <div className="space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-bold">
                  <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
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
                className="line-clamp-1 text-[13px] font-semibold [overflow-wrap:anywhere]"
              >
                {commitment.stepLabel ?? "Retorno pendente"}
              </p>
            </div>
          ) : commitment.urgency === "missing" ? (
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5 font-medium text-[var(--att-ink-secondary)]">
                <CircleDashed className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{commitment.primaryText}</span>
              </span>
              {!readOnly && onQuickScheduleReturn ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onQuickScheduleReturn(atendimento);
                  }}
                  className="shrink-0 rounded-md px-1.5 py-0.5 text-xs font-semibold text-[var(--att-primary)] underline underline-offset-2 hover:bg-[var(--att-primary-soft)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--att-primary)]"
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
                  className={cn(
                    "size-3.5 shrink-0 self-center",
                    commitment.urgency === "today"
                      ? "text-[var(--att-primary)]"
                      : "text-[var(--att-ink-secondary)]",
                  )}
                  aria-hidden="true"
                />
                <span className="min-w-0 truncate">
                  {commitment.stepLabel ?? `Retorno ${commitment.deadlineLabel ?? ""}`}
                </span>
              </span>
              {commitment.stepLabel && commitment.deadlineLabel ? (
                <span
                  className={cn(
                    "shrink-0 text-xs font-semibold tabular-nums",
                    commitment.urgency === "today"
                      ? "text-[var(--att-primary)]"
                      : "text-[var(--att-ink-secondary)]",
                  )}
                >
                  {commitment.deadlineLabel}
                </span>
              ) : null}
            </div>
          )}
        </div>

        {/* Estado honesto do vínculo com a Agenda quando relevante */}
        {showVisit ? (
          <AtendimentoVisitStatus
            atendimento={atendimento}
            compact
            onSchedule={() => void onStageChange(atendimento.id, "visita")}
          />
        ) : null}

        {/* Motivo de perda em superfície neutra */}
        {isLost && atendimento.motivoPerda?.trim() ? (
          <p className="line-clamp-2 rounded-lg border border-[var(--att-border)] bg-[var(--att-surface-subtle)] px-2.5 py-1.5 text-xs leading-4 text-[var(--att-ink-secondary)] [overflow-wrap:anywhere]">
            <strong className="font-semibold text-[var(--att-ink)]">Motivo:</strong>{" "}
            {atendimento.motivoPerda}
          </p>
        ) : null}

        {/* Linha 4: Responsável estável + contato a um gesto */}
        <footer className="flex items-center justify-between gap-2 pt-0.5 text-xs">
          <span className="inline-flex min-w-0 items-center gap-1.5 text-[var(--att-ink-secondary)]">
            <UserRound className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate font-medium text-[var(--att-ink)]">
              {atendimento.corretorNome?.trim() || "Sem corretor"}
            </span>
          </span>

          {whatsapp ? (
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(event) => event.stopPropagation()}
              aria-label={`Falar com ${name} no WhatsApp`}
              title="Falar no WhatsApp"
              className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-lg border border-[#267d53]/30 bg-[#eaf6ef] px-2 py-0.5 text-xs font-semibold text-[#175538] transition-colors duration-150 hover:bg-[#d8efe1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)] dark:border-[#5cc490]/30 dark:bg-[#267d53]/20 dark:text-[#b5ebd0]"
            >
              <MessageCircle className="size-3.5 shrink-0" aria-hidden="true" />
              WhatsApp
            </a>
          ) : (
            <span
              className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-lg border border-[var(--att-border)] bg-[var(--att-surface-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--att-ink-secondary)]"
              title="Telefone ausente ou inválido para WhatsApp"
            >
              <PhoneOff className="size-3 shrink-0" aria-hidden="true" />
              Sem telefone
            </span>
          )}
        </footer>

        {/* Linha secundária opcional: última ação quando acrescenta contexto */}
        {lastAction ? (
          <p
            title={`${attendanceEventLabel(lastAction.tipo)}: ${lastAction.descricao}`}
            className="truncate border-t border-[var(--att-border)]/70 pt-1.5 text-xs text-[var(--att-ink-secondary)]"
          >
            <span className="font-semibold text-[var(--att-ink)]/80">
              {attendanceEventLabel(lastAction.tipo)}
            </span>
            {lastAction.descricao?.trim() &&
            lastAction.descricao.trim() !== attendanceEventLabel(lastAction.tipo)
              ? ` · ${lastAction.descricao.trim()}`
              : ""}
          </p>
        ) : null}
      </div>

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
