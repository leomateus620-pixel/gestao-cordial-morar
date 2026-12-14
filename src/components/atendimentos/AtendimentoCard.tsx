import { contactWhen } from "@/lib/attendances/contact";
import { memo, useEffect, useRef } from "react";
import { GripVertical, MessageCircle, UserRound } from "lucide-react";
import { AttendancePriority } from "./AttendancePriority";
import { AtendimentoCardMenu } from "./AtendimentoCardMenu";
import { AtendimentoRegistrationDate } from "./AtendimentoRegistrationDate";
import { StageIcon } from "./StageHeading";
import { canSeeFinancialInsights } from "@/lib/access-control";
import { useSession } from "@/lib/auth-mock";
import type { AtendimentoActionPayload } from "@/components/atendimentos/AtendimentoActionsDialog";
import { pipelineStageUi } from "@/components/atendimentos/pipeline-ui";
import { formatAttendanceInterestSummary } from "@/lib/atendimentos/commitment";
import { formatCompactCurrency, whatsappHref } from "@/services/atendimentos";
import { pipelineStageLabel, type Atendimento, type PipelineStage } from "@/types/atendimento";
import { cn } from "@/lib/utils";

type Props = {
  atendimento: Atendimento;
  onOpen: (atendimento: Atendimento) => void;
  onStageChange: (id: string, stage: PipelineStage) => Promise<void> | void;
  onAction?: (payload: AtendimentoActionPayload, atendimento: Atendimento) => Promise<void> | void;
  onQuickScheduleReturn?: (atendimento: Atendimento) => void;
  brokerOptions?: Array<{ id: string; nome: string }>;
  canDrag?: boolean;
  savingMove?: boolean;
  showStageBadge?: boolean;
  isOriginActive?: boolean;
  showConfirmBeam?: boolean;
  onConfirmBeamEnd?: () => void;
  compact?: boolean;
};

export const AtendimentoCard = memo(function AtendimentoCard({
  atendimento,
  onOpen,
  onStageChange,
  onQuickScheduleReturn,
  canDrag,
  savingMove,
  showStageBadge = false,
  isOriginActive = false,
  showConfirmBeam = false,
  onConfirmBeamEnd,
  compact = true,
}: Props) {
  const financial = canSeeFinancialInsights(useSession());
  const cardRef = useRef<HTMLElement>(null);
  const moveFocusRef = useRef<{
    card: HTMLElement;
    container: HTMLElement;
    menu: HTMLElement | null;
    neighbors: HTMLButtonElement[];
  } | null>(null);

  const name = atendimento.clienteNome?.trim() || "Contato sem nome";
  const interest = formatAttendanceInterestSummary(atendimento);
  const { orcamentoMin: min, orcamentoMax: max } = atendimento;
  const price =
    financial && (min || max)
      ? min && max
        ? formatCompactCurrency(min) + " – " + formatCompactCurrency(max)
        : (max ? "Até " : "A partir de ") + formatCompactCurrency((max || min)!)
      : null;
  const whatsapp = whatsappHref(atendimento.telefone);
  const stageUi = pipelineStageUi[atendimento.pipelineStage];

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
      className={cn("att-record group relative overflow-hidden", !compact && "att-roomy")}
    >
      <div>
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
                <StageIcon stage={atendimento.pipelineStage} size={14} />
                {pipelineStageLabel(atendimento.pipelineStage)}
              </span>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            {canDrag && (
              <button
                type="button"
                className="att-grip"
                disabled={savingMove}
                aria-label={"Mover " + name + " · use o menu de ações pelo teclado"}
                title="Arraste para outra etapa ou use o menu de ações"
                onClick={(event) => {
                  event.stopPropagation();
                  if (!event.detail)
                    (event.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
                }}
              >
                <GripVertical size={17} />
              </button>
            )}
            <AtendimentoCardMenu
              atendimento={atendimento}
              onOpen={onOpen}
              onStageChange={onStageChange}
              onQuickScheduleReturn={onQuickScheduleReturn}
              onBeforeMove={captureMoveFocus}
            />
          </div>
        </header>

        <AtendimentoRegistrationDate criadoEm={atendimento.criadoEm} />
        <p title={interest} className="att-interest">
          {interest}
          {price && <span> · {price}</span>}
        </p>
        <AttendancePriority
          item={atendimento}
          onStageChange={onStageChange}
          onReturn={onQuickScheduleReturn}
          onOpen={onOpen}
        />
        <footer>
          <span title={atendimento.corretorNome}>
            <UserRound size={15} aria-hidden />
            <span>{atendimento.corretorNome?.trim() || "Sem corretor"}</span>
          </span>
          {whatsapp && (
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={"Falar com " + name + " no WhatsApp"}
            >
              <MessageCircle size={16} aria-hidden />
              WhatsApp
            </a>
          )}
        </footer>
        {atendimento.ultimoContato && (
          <p className="att-note tabular-nums">
            <time dateTime={atendimento.ultimoContato}>
              Último contato · {contactWhen(atendimento.ultimoContato)}
            </time>
          </p>
        )}
        {lastAction &&
          (lastAction.tipo === "note" || lastAction.tipo === "observation") &&
          lastAction.descricao?.trim() && (
            <p title={lastAction.descricao} className="att-note">
              {lastAction.descricao}
            </p>
          )}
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
});
