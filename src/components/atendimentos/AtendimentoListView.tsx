import { useMemo, useState } from "react";
import { ArrowUpDown, MessageCircle, PhoneOff, UserRound } from "lucide-react";
import { AtendimentoCardMenu } from "@/components/atendimentos/AtendimentoCardMenu";
import { AttendancePriority } from "./AttendancePriority";
import { AtendimentoCard } from "./AtendimentoCard";
import { AtendimentoRegistrationDate } from "./AtendimentoRegistrationDate";
import { StageIcon } from "./StageHeading";
import { useAttendanceReadOnly } from "@/components/atendimentos/attendance-read-only";
import type { AtendimentoCardDensity } from "@/components/atendimentos/AtendimentoCompactCard";
import { pipelineStageUi } from "@/components/atendimentos/pipeline-ui";
import { formatAttendanceInterestSummary } from "@/lib/atendimentos/commitment";
import {
  DEFAULT_ATTENDANCE_SORT,
  selectStageAttendances,
  type StageAttendanceSort,
} from "@/lib/atendimentos/stage-workspace";
import { useIsDesktopViewport } from "@/lib/atendimentos/use-media-query";
import { whatsappHref } from "@/services/atendimentos";
import {
  attendanceEventLabel,
  pipelineStageLabel,
  type Atendimento,
  type PipelineStage,
} from "@/types/atendimento";
import { cn } from "@/lib/utils";

const INITIAL_LIST_PAGE = 50;
const LIST_PAGE_STEP = 50;

type Props = {
  atendimentos: Atendimento[];
  scopeLabel: string;
  density: AtendimentoCardDensity;
  onDensityChange: (next: AtendimentoCardDensity) => void;
  highlightId?: string;
  activeDetailId?: string | null;
  confirmedBeamId?: string | null;
  onConfirmedBeamEnd?: () => void;
  onOpenDetail: (atendimento: Atendimento) => void;
  onStageChange: (id: string, stage: PipelineStage) => Promise<void> | void;
  onQuickScheduleReturn?: (atendimento: Atendimento) => void;
};

export function AtendimentoListView({
  atendimentos,
  scopeLabel,
  density,
  onDensityChange,
  highlightId,
  activeDetailId,
  confirmedBeamId,
  onConfirmedBeamEnd,
  onOpenDetail,
  onStageChange,
  onQuickScheduleReturn,
}: Props) {
  const isDesktop = useIsDesktopViewport();
  const readOnly = useAttendanceReadOnly();
  const [sort, setSort] = useState<StageAttendanceSort>(DEFAULT_ATTENDANCE_SORT);
  const [limit, setLimit] = useState(INITIAL_LIST_PAGE);

  const ordered = useMemo(
    () => selectStageAttendances(atendimentos, "", sort),
    [atendimentos, sort],
  );

  const pinnedId = highlightId ?? activeDetailId;
  const shownCount = useMemo(() => {
    if (ordered.length <= limit) return ordered.length;
    if (!pinnedId) return limit;
    const idx = ordered.findIndex((item) => item.id === pinnedId);
    return idx >= limit ? Math.min(ordered.length, idx + 10) : limit;
  }, [ordered, limit, pinnedId]);

  const visibleRows = ordered.slice(0, shownCount);

  return (
    <section aria-label="Lista de atendimentos" className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] px-3 py-2 text-xs">
        <p className="font-medium text-[var(--att-ink-secondary)] tabular-nums">
          <strong className="font-semibold text-[var(--att-ink)]">{ordered.length}</strong>{" "}
          atendimento{ordered.length === 1 ? "" : "s"} · {scopeLabel}
        </p>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <label className="inline-flex min-w-0 flex-wrap items-center gap-1.5 text-[var(--att-ink-secondary)]">
            <ArrowUpDown className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="font-medium">Ordem:</span>
            <select
              aria-label="Ordenar lista de atendimentos"
              value={sort}
              onChange={(event) => setSort(event.target.value as StageAttendanceSort)}
              className="min-h-8 rounded-lg border border-[var(--att-border)] bg-[var(--att-surface)] px-2 text-xs font-semibold text-[var(--att-ink)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--att-primary)]"
            >
              <option value="encaminhamento">Encaminhamento recente</option>
              <option value="retorno">Próximo retorno</option>
              <option value="atualizacao">Atualização recente</option>
              <option value="criacao">Criação recente</option>
              <option value="nome">Nome (A–Z)</option>
            </select>
          </label>

          <div
            role="group"
            aria-label="Densidade da lista"
            className="inline-flex items-center rounded-lg border border-[var(--att-border)] bg-[var(--att-surface-subtle)] p-0.5"
          >
            {(["compacta", "confortavel"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={density === mode}
                onClick={() => onDensityChange(mode)}
                className={cn(
                  "min-h-7 rounded-md px-2 text-xs font-semibold transition-colors duration-150",
                  density === mode
                    ? "bg-[var(--att-surface-elevated)] text-[var(--att-ink)] shadow-xs"
                    : "text-[var(--att-ink-secondary)] hover:text-[var(--att-ink)]",
                )}
              >
                {mode === "compacta" ? "Compacta" : "Confortável"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isDesktop ? (
        <div className="overflow-x-auto rounded-2xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)]">
          <table className="w-full table-fixed border-collapse text-left">
            <thead className="sticky top-0 z-10 border-b border-[var(--att-border)] bg-[var(--att-surface-subtle)] text-xs font-semibold text-[var(--att-ink-secondary)]">
              <tr>
                <th scope="col" className="w-[29%] px-3.5 py-2.5">
                  Cliente e interesse
                </th>
                <th scope="col" className="w-[15%] px-2.5 py-2.5">
                  Etapa
                </th>
                <th
                  scope="col"
                  aria-sort={sort === "retorno" ? "ascending" : "none"}
                  className="w-[27%] px-2.5 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSort((current) =>
                        current === "retorno" ? DEFAULT_ATTENDANCE_SORT : "retorno",
                      )
                    }
                    className="inline-flex items-center gap-1 font-semibold text-[var(--att-ink)] hover:text-[var(--att-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)]"
                  >
                    Próxima ação e prazo
                    <ArrowUpDown className="size-3.5 opacity-75" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" className="w-[14%] px-2.5 py-2.5">
                  Corretor
                </th>
                <th scope="col" className="w-[15%] px-3 py-2.5 text-right">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--att-border)]/75 text-sm">
              {visibleRows.map((atendimento) => {
                const name = atendimento.clienteNome?.trim() || "Contato sem nome";
                const interest = formatAttendanceInterestSummary(atendimento);

                const whatsapp = whatsappHref(atendimento.telefone);
                const stageUi = pipelineStageUi[atendimento.pipelineStage];
                const isOrigin = activeDetailId === atendimento.id;
                const isBeam = confirmedBeamId === atendimento.id;

                const padY = density === "compacta" ? "py-2.5" : "py-3.5";

                return (
                  <tr
                    key={atendimento.id}
                    data-attendance-row={atendimento.id}
                    data-origin-active={isOrigin ? "true" : undefined}
                    className={cn(
                      "relative transition-colors duration-150",
                      isOrigin
                        ? "bg-[var(--att-primary-soft)]/70"
                        : "hover:bg-[var(--att-surface)]",
                    )}
                  >
                    <td className={cn("max-w-sm px-4 align-top", padY)}>
                      <button
                        id={`atendimento-open-${atendimento.id}`}
                        type="button"
                        onClick={() => onOpenDetail(atendimento)}
                        aria-label={`Abrir atendimento de ${name}`}
                        className="block max-w-full rounded text-left text-[15px] font-semibold leading-5 text-[var(--att-ink)] hover:text-[var(--att-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)] [overflow-wrap:anywhere]"
                      >
                        {name}
                      </button>
                      <AtendimentoRegistrationDate criadoEm={atendimento.criadoEm} />
                      <p
                        title={interest}
                        className="mt-0.5 truncate text-[13px] text-[var(--att-ink-secondary)]"
                      >
                        {interest}
                      </p>
                      {atendimento.pipelineStage === "perdido" &&
                      atendimento.motivoPerda?.trim() ? (
                        <p className="mt-1 truncate text-xs text-[var(--att-ink-secondary)]">
                          Motivo: {atendimento.motivoPerda}
                        </p>
                      ) : atendimento.ultimaAcao?.tipo === "note" ? (
                        <p className="mt-0.5 truncate text-xs text-[var(--att-ink-secondary)]">
                          {attendanceEventLabel(atendimento.ultimaAcao.tipo)}
                          {atendimento.ultimaAcao.descricao?.trim() &&
                          atendimento.ultimaAcao.descricao.trim() !==
                            attendanceEventLabel(atendimento.ultimaAcao.tipo)
                            ? ` · ${atendimento.ultimaAcao.descricao.trim()}`
                            : ""}
                        </p>
                      ) : null}
                      {isBeam ? (
                        <span
                          className="attendance-confirm-beam"
                          aria-hidden="true"
                          onAnimationEnd={onConfirmedBeamEnd}
                        />
                      ) : null}
                    </td>

                    <td className={cn("px-3 align-top", padY)}>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-xs font-semibold",
                          stageUi.badge,
                        )}
                      >
                        <StageIcon stage={atendimento.pipelineStage} size={15} />
                        {pipelineStageLabel(atendimento.pipelineStage)}
                      </span>
                    </td>
                    <td className={cn("px-2.5 align-top", padY)}>
                      <AttendancePriority
                        item={atendimento}
                        onStageChange={onStageChange}
                        onReturn={onQuickScheduleReturn}
                        onOpen={onOpenDetail}
                      />
                    </td>

                    <td className={cn("px-2.5 align-top text-[13px]", padY)}>
                      <span className="flex items-center gap-1.5 font-medium text-[var(--att-ink)]">
                        <UserRound
                          className="size-3.5 shrink-0 text-[var(--att-ink-secondary)]"
                          aria-hidden="true"
                        />
                        <span
                          title={atendimento.corretorNome?.trim() || "Sem corretor"}
                          className="truncate"
                        >
                          {atendimento.corretorNome?.trim() || "Sem corretor"}
                        </span>
                      </span>
                    </td>

                    <td className={cn("px-2.5 text-right align-top", padY)}>
                      <div className="inline-flex items-center justify-end gap-1">
                        {whatsapp ? (
                          <a
                            href={whatsapp}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Falar com ${name} no WhatsApp`}
                            title="Falar no WhatsApp"
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#267d53]/30 bg-[#eaf6ef] px-2.5 text-xs font-semibold text-[#175538] transition-colors duration-150 hover:bg-[#d8efe1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)] dark:border-[#5cc490]/30 dark:bg-[#267d53]/20 dark:text-[#b5ebd0]"
                          >
                            <MessageCircle className="size-3.5 shrink-0" aria-hidden="true" />
                            WhatsApp
                          </a>
                        ) : (
                          <span
                            className="inline-flex min-h-8 items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--att-border)] bg-[var(--att-surface-subtle)] px-2 text-xs font-medium text-[var(--att-ink-secondary)]"
                            title="Telefone ausente ou inválido para WhatsApp"
                          >
                            <PhoneOff className="size-3 shrink-0" aria-hidden="true" />
                            <span>Sem tel.</span>
                          </span>
                        )}
                        <AtendimentoCardMenu
                          atendimento={atendimento}
                          onOpen={onOpenDetail}
                          onStageChange={onStageChange}
                          onQuickScheduleReturn={onQuickScheduleReturn}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <ul role="list" className="space-y-2.5">
          {visibleRows.map((item) => (
            <li key={item.id} data-attendance-row={item.id}>
              <AtendimentoCard
                atendimento={item}
                showStageBadge
                compact={density === "compacta"}
                onOpen={onOpenDetail}
                onStageChange={onStageChange}
                onQuickScheduleReturn={onQuickScheduleReturn}
                isOriginActive={activeDetailId === item.id}
                showConfirmBeam={confirmedBeamId === item.id}
                onConfirmBeamEnd={onConfirmedBeamEnd}
              />
            </li>
          ))}
        </ul>
      )}

      {shownCount < ordered.length ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] px-3.5 py-2.5 text-xs text-[var(--att-ink-secondary)]">
          <span className="tabular-nums">
            Mostrando {shownCount} de {ordered.length} atendimentos
          </span>
          <div className="inline-flex items-center gap-3">
            <button
              type="button"
              onClick={() => setLimit((current) => current + LIST_PAGE_STEP)}
              className="font-semibold text-[var(--att-primary)] underline underline-offset-2 hover:text-[var(--att-primary-hover)]"
            >
              Mostrar +{Math.min(LIST_PAGE_STEP, ordered.length - shownCount)}
            </button>
            {ordered.length - shownCount > LIST_PAGE_STEP ? (
              <button
                type="button"
                onClick={() => setLimit(ordered.length)}
                className="font-medium text-[var(--att-ink-secondary)] underline underline-offset-2 hover:text-[var(--att-ink)]"
              >
                Mostrar todos
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
