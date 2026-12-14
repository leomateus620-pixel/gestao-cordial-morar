import { contactWhen, contactEventSchema } from "@/lib/attendances/contact";
import { StageIcon } from "./StageHeading";
import { SavedAttendanceProperties } from "./AttendancePropertyCards";
import { AttendancePriority } from "./AttendancePriority";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAttendanceReadOnly } from "./attendance-read-only";
import { AtendimentoConvertSaleCard } from "./AtendimentoConvertSaleCard";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BriefcaseBusiness,
  Building2,
  CalendarCheck2,
  CalendarClock,
  Edit3,
  ExternalLink,
  FilePenLine,
  History,
  Mail,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  PauseCircle,
  Phone,
  PlayCircle,
  Send,
  UserCheck,
  UserRoundCog,
  X,
  XCircle,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AtendimentoActionsDialog,
  type AtendimentoActionKind,
  type AtendimentoActionPayload,
} from "@/components/atendimentos/AtendimentoActionsDialog";
import { pipelineStageUi } from "@/components/atendimentos/pipeline-ui";
import { AtendimentoRegistrationDate } from "./AtendimentoRegistrationDate";
import {
  addAttendanceNote,
  listAttendanceHistory,
  type AttendanceHistoryEvent,
} from "@/lib/attendances/attendances.functions";
import { markAttendanceFirstOpened } from "@/lib/attendances/assignments.functions";
import { formatEffectiveAttendanceStatus } from "@/lib/atendimentos/commitment";
import {
  ACTIVE_PIPELINE_STAGES,
  WAITING_PIPELINE_STAGE,
  attendanceEventLabel,
  atendimentoDormitoriosLabel,
  atendimentoFinalidadeLabel,
  atendimentoFonteProspeccaoLabel,
  atendimentoImobiliariaLabel,
  atendimentoOrigemLabel,
  atendimentoPrioridadeLabel,
  atendimentoTipoImovelLabel,
  pipelineStageLabel,
  type Atendimento,
  type PipelineStage,
} from "@/types/atendimento";
import {
  describeAttendanceHistoryEvent,
  formatAtendimentoBudget,
  formatDateTime,
  formatExactDateTime,
  getPipelineContext,
  whatsappHref,
} from "@/services/atendimentos";
import { ATTENDANCES_QUERY_KEY, attendanceHistoryQueryKey } from "@/hooks/useAttendances";
import { useSession } from "@/lib/auth-mock";
import { cn } from "@/lib/utils";

type Props = {
  contactEventId?: string;
  atendimento: Atendimento | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
  onStageChange: (id: string, stage: PipelineStage) => Promise<void> | void;
  onAction: (payload: AtendimentoActionPayload, atendimento: Atendimento) => Promise<void> | void;
  onEdit: (atendimento: Atendimento) => void;
  onConvert: (id: string) => Promise<void> | void;
  onRegisterProposal: (atendimento: Atendimento) => Promise<void> | void;
  onCloseAttendance: (atendimento: Atendimento) => Promise<void> | void;
  brokerOptions?: Array<{ id: string; nome: string }>;
  canAssignBroker?: boolean;
  canManageTerminalState?: boolean;
};

export function AtendimentoDetailDrawer({
  contactEventId,
  atendimento,
  open,
  onOpenChange,
  onCloseAutoFocus,
  onStageChange,
  onAction,
  onEdit,
  onConvert,
  onRegisterProposal,
  onCloseAttendance,
  brokerOptions = [],
  canAssignBroker = false,
  canManageTerminalState = false,
}: Props) {
  const [note, setNote] = useState("");
  const [activeKind, setActiveKind] = useState<AtendimentoActionKind | null>(null);
  const [confirmAction, setConfirmAction] = useState<"close" | null>(null);
  const [stagePending, setStagePending] = useState(false);
  const qc = useQueryClient();
  const session = useSession();
  const readOnly = useAttendanceReadOnly();

  const historyQuery = useQuery({
    queryKey: [...attendanceHistoryQueryKey(atendimento?.id), session?.id],
    queryFn: () => listAttendanceHistory({ data: { attendanceId: atendimento!.id } }),
    enabled: Boolean(session?.id && atendimento?.id && open),
    staleTime: 10_000,
  });

  const noteMutation = useMutation({
    mutationFn: (texto: string) =>
      addAttendanceNote({ data: { attendanceId: atendimento!.id, texto } }),
    onSuccess: () => {
      setNote("");
      toast.success("Nota adicionada ao histórico.");
      qc.invalidateQueries({ queryKey: attendanceHistoryQueryKey(atendimento?.id) });
      qc.invalidateQueries({ queryKey: ATTENDANCES_QUERY_KEY });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Erro ao registrar nota."),
  });

  useEffect(() => {
    if (!open) {
      setNote("");
      setActiveKind(null);
      setConfirmAction(null);
    }
  }, [open]);

  // Canonical first-open trigger: fires only when the detail is actually
  // opened AND real attendance data is available.
  const firstOpenSentRef = useRef<string | null>(null);
  const attendanceIdForOpen = atendimento?.id ?? null;
  const userIdForOpen = session?.id;
  useEffect(() => {
    if (readOnly || !open || !attendanceIdForOpen || !userIdForOpen) return;
    const firstOpenKey = `${userIdForOpen}:${attendanceIdForOpen}`;
    if (firstOpenSentRef.current === firstOpenKey) return;
    firstOpenSentRef.current = firstOpenKey;
    markAttendanceFirstOpened({ data: { attendanceId: attendanceIdForOpen } })
      .then((result) => {
        if (!result?.ok || result.noop) return;
        qc.invalidateQueries({ queryKey: attendanceHistoryQueryKey(attendanceIdForOpen) });
        qc.invalidateQueries({ queryKey: ATTENDANCES_QUERY_KEY, refetchType: "none" });
        qc.invalidateQueries({ queryKey: ["notifications"] });
        qc.invalidateQueries({ queryKey: ["attendance-assignment", attendanceIdForOpen] });
        qc.invalidateQueries({ queryKey: ["corretores-response-metrics"] });
      })
      .catch(() => {
        if (firstOpenSentRef.current === firstOpenKey) firstOpenSentRef.current = null;
      });
  }, [readOnly, open, attendanceIdForOpen, userIdForOpen, qc]);

  if (!atendimento) return null;
  const pipeline = getPipelineContext(atendimento);
  const effectiveStatus = formatEffectiveAttendanceStatus(atendimento);
  const whatsapp = whatsappHref(atendimento.telefone);
  const converted = atendimento.convertidoEmCliente || Boolean(atendimento.clienteConvertidoId);

  async function changeStage(stage: PipelineStage) {
    if (readOnly || stage === atendimento!.pipelineStage || stagePending) return;
    setStagePending(true);
    try {
      await onStageChange(atendimento!.id, stage);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao mudar etapa.");
    } finally {
      setStagePending(false);
    }
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          onCloseAutoFocus={onCloseAutoFocus}
          side="right"
          closeLabel="Fechar"
          className="attendance-workspace att-detail h-[100dvh] w-screen max-w-none overflow-hidden border-l border-[var(--att-border)] bg-[var(--att-bg)] p-0 shadow-2xl data-[state=closed]:duration-200 data-[state=open]:duration-200 motion-reduce:data-[state=closed]:duration-0 motion-reduce:data-[state=open]:duration-0 sm:w-[min(94vw,880px)] sm:max-w-[880px] [&>button]:hidden"
        >
          <div className="flex h-full min-h-0 flex-col">
            {/* Cabeçalho fixo com nome, contato rápido e fechamento sempre alcançável */}
            <SheetHeader className="relative z-20 shrink-0 border-b border-[var(--att-border)] bg-[var(--att-surface-elevated)] px-4 py-3 text-left sm:px-6 sm:py-4">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-xs font-semibold",
                        pipelineStageUi[atendimento.pipelineStage].badge,
                      )}
                    >
                      <StageIcon stage={atendimento.pipelineStage} size={16} />
                      {pipelineStageLabel(atendimento.pipelineStage)}
                    </span>
                    <span className="text-xs font-medium text-[var(--att-ink-secondary)]">
                      {effectiveStatus}
                    </span>
                  </div>
                  <SheetTitle
                    data-attendance-title
                    tabIndex={-1}
                    className="mt-1.5 line-clamp-2 font-display text-xl font-semibold leading-6 tracking-tight text-[var(--att-ink)] outline-none sm:text-2xl sm:leading-7 [overflow-wrap:anywhere]"
                  >
                    {atendimento.clienteNome}
                  </SheetTitle>
                  <SheetDescription className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[var(--att-ink-secondary)]">
                    <span>{atendimentoFinalidadeLabel(atendimento.finalidade)}</span>
                    <span>{atendimento.corretorNome ?? "Corretor a definir"}</span>
                    <AtendimentoRegistrationDate criadoEm={atendimento.criadoEm} prominent />
                  </SheetDescription>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {readOnly ? null : (
                    <button
                      type="button"
                      onClick={() => onEdit(atendimento)}
                      className="hidden min-h-10 items-center gap-1.5 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface)] px-3 text-xs font-semibold text-[var(--att-ink)] transition-colors duration-150 hover:border-[var(--att-primary)] hover:text-[var(--att-primary)] sm:inline-flex"
                    >
                      <Edit3 className="size-3.5" aria-hidden="true" />
                      Editar atendimento
                    </button>
                  )}
                  <SheetClose asChild>
                    <button
                      type="button"
                      className="grid size-10 place-items-center rounded-xl border border-[var(--att-border)] bg-[var(--att-surface)] text-[var(--att-ink)] transition-colors duration-150 hover:border-[var(--att-border-strong)] hover:bg-[var(--att-surface-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)]"
                      aria-label="Fechar atendimento"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </SheetClose>
                </div>
              </div>

              {/* Barra de contato no topo */}
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--att-border)]/75 pt-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--att-surface)] px-2.5 py-1.5 font-semibold text-[var(--att-ink)]">
                  <Phone className="size-3.5 text-[var(--att-ink-secondary)]" aria-hidden="true" />
                  {atendimento.telefone || "Telefone não informado"}
                </span>
                {atendimento.email ? (
                  <span className="inline-flex min-w-0 items-center gap-1.5 rounded-lg bg-[var(--att-surface)] px-2.5 py-1.5 font-medium text-[var(--att-ink-secondary)]">
                    <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{atendimento.email}</span>
                  </span>
                ) : null}
                <span className="text-[var(--att-ink-secondary)]">
                  Preferência: {contactPreferenceLabel(atendimento.contatoPreferencial)}
                </span>
                {whatsapp ? (
                  <a
                    href={whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Falar com ${atendimento.clienteNome} no WhatsApp`}
                    className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[#1f6e49] px-3.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#175538] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--att-primary)]"
                  >
                    <MessageCircle className="size-3.5" aria-hidden="true" />
                    Falar no WhatsApp
                    <ExternalLink className="size-3 opacity-80" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="ml-auto rounded-lg border border-[var(--att-border)] bg-[var(--att-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--att-ink-secondary)]">
                    WhatsApp indisponível: telefone ausente ou inválido
                  </span>
                )}
              </div>
            </SheetHeader>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-5">
              <div className="space-y-4">
                {/* 1. Próxima decisão logo abaixo do topo */}
                <SectionCard eyebrow="Compromisso" title="Próxima ação" icon={BriefcaseBusiness}>
                  <AttendancePriority
                    item={atendimento}
                    onStageChange={onStageChange}
                    onReturn={() => setActiveKind("criar-retorno")}
                    onOpen={() => setActiveKind("criar-retorno")}
                    detail
                  />
                  {atendimento.visita && !readOnly && (
                    <button
                      type="button"
                      onClick={() => setActiveKind("criar-retorno")}
                      className="mt-2 min-h-11 text-sm font-semibold text-primary"
                    >
                      Definir outro retorno
                    </button>
                  )}

                  <StageProgress
                    atendimento={atendimento}
                    pending={stagePending || readOnly}
                    onPick={(stage) => {
                      if (readOnly) return;
                      if (
                        stage === "fechamento" &&
                        canManageTerminalState &&
                        atendimento.pipelineStage !== "fechamento"
                      ) {
                        setConfirmAction("close");
                        return;
                      }
                      void changeStage(stage);
                    }}
                  />

                  <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <DataPoint label="Prioridade">
                      {atendimentoPrioridadeLabel(atendimento.prioridade)}
                    </DataPoint>
                    <DataPoint label="Origem">
                      {atendimentoOrigemLabel(atendimento.origem)}
                    </DataPoint>
                    <DataPoint label="Imobiliária">
                      {atendimentoImobiliariaLabel(atendimento.imobiliaria)}
                    </DataPoint>
                    <DataPoint label="Fonte de prospecção">
                      {atendimentoFonteProspeccaoLabel(atendimento.fonteProspeccao)}
                    </DataPoint>
                    <DataPoint label="Última transição" wide>
                      {pipeline.transitionAt
                        ? formatDateTime(pipeline.transitionAt)
                        : "Ainda não registrada"}
                      {pipeline.transitionActor ? ` · ${pipeline.transitionActor}` : ""}
                      {pipeline.transitionSource
                        ? ` (${sourceLabel(pipeline.transitionSource)})`
                        : ""}
                    </DataPoint>
                  </dl>
                </SectionCard>

                {/* 2. Ações operacionais (respeitando perfil readOnly) */}
                {readOnly ? (
                  <p className="rounded-xl border border-[var(--att-border)] bg-[var(--att-surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--att-ink-secondary)]">
                    Somente consulta: este perfil não cadastra nem altera atendimentos.
                  </p>
                ) : (
                  <SectionCard
                    eyebrow="Operação"
                    title="Ações do atendimento"
                    icon={MoreHorizontal}
                  >
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <ActionButton icon={Edit3} onClick={() => onEdit(atendimento)}>
                        Editar atendimento
                      </ActionButton>
                      {canAssignBroker ? (
                        <ActionButton
                          icon={UserRoundCog}
                          onClick={() => setActiveKind("vincular-corretor")}
                        >
                          Atribuir corretor
                        </ActionButton>
                      ) : null}
                      <ActionButton
                        icon={CalendarClock}
                        onClick={() => setActiveKind("criar-retorno")}
                      >
                        Agendar retorno
                      </ActionButton>
                      <ActionButton
                        icon={CalendarCheck2}
                        onClick={() => void onStageChange(atendimento.id, "visita")}
                      >
                        Criar visita
                      </ActionButton>
                      <ActionButton
                        icon={FilePenLine}
                        onClick={() => void onRegisterProposal(atendimento)}
                      >
                        Registrar proposta
                      </ActionButton>
                      <ActionButton
                        icon={UserCheck}
                        disabled={converted}
                        onClick={() => void onConvert(atendimento.id)}
                      >
                        {converted ? "Cliente vinculado" : "Vincular a cliente"}
                      </ActionButton>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--att-border)]/75 pt-3">
                      {atendimento.pipelineStage === WAITING_PIPELINE_STAGE ? (
                        <button
                          type="button"
                          disabled={stagePending}
                          onClick={() => void changeStage("primeiro_contato")}
                          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--att-primary)]/40 bg-[var(--att-primary-soft)] px-3.5 text-xs font-semibold text-[var(--att-primary)] transition-colors duration-150 hover:brightness-98 disabled:opacity-60"
                        >
                          <PlayCircle className="size-4 shrink-0" aria-hidden="true" />
                          Retomar atendimento
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={stagePending}
                          onClick={() => void changeStage(WAITING_PIPELINE_STAGE)}
                          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface)] px-3.5 text-xs font-semibold text-[var(--att-ink)] transition-colors duration-150 hover:border-[var(--att-border-strong)] disabled:opacity-60"
                        >
                          <PauseCircle className="size-4 shrink-0" aria-hidden="true" />
                          Colocar em espera
                        </button>
                      )}

                      {canManageTerminalState ? (
                        <button
                          type="button"
                          onClick={() => setActiveKind("motivo-perda")}
                          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--att-danger-border)] bg-[var(--att-danger-bg)] px-3.5 text-xs font-semibold text-[var(--att-danger)] transition-colors duration-150 hover:brightness-98"
                        >
                          <XCircle className="size-4 shrink-0" aria-hidden="true" />
                          Marcar como perdido
                        </button>
                      ) : null}
                    </div>
                  </SectionCard>
                )}

                {/* 3. Interesse comercial + Imóveis vinculados */}
                <SectionCard eyebrow="Demanda" title="Interesse comercial" icon={Building2}>
                  <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <DataPoint label="Finalidade">
                      {atendimentoFinalidadeLabel(atendimento.finalidade)}
                    </DataPoint>
                    <DataPoint label="Tipo">
                      {atendimentoTipoImovelLabel(atendimento.tipoImovel)}
                    </DataPoint>
                    <DataPoint label="Dormitórios">
                      {atendimentoDormitoriosLabel(atendimento.dormitorios)}
                    </DataPoint>
                    <DataPoint label="Bairro / região">
                      {atendimento.bairroInteresse ?? "A definir"}
                    </DataPoint>
                    <DataPoint label="Orçamento" wide>
                      {formatAtendimentoBudget(atendimento)}
                    </DataPoint>
                  </dl>

                  {!readOnly && (
                    <SavedAttendanceProperties
                      id={atendimento.id}
                      version={atendimento.atualizadoEm}
                    />
                  )}

                  {atendimento.interesseDescricao ? (
                    <div className="mt-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--att-ink-secondary)]">
                        Descrição do interesse
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-[var(--att-ink)]">
                        {atendimento.interesseDescricao}
                      </p>
                    </div>
                  ) : null}
                  {atendimento.observacoes ? (
                    <div className="mt-3 border-t border-[var(--att-border)]/75 pt-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--att-ink-secondary)]">
                        Observações internas
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-[var(--att-ink)]">
                        {atendimento.observacoes}
                      </p>
                    </div>
                  ) : null}
                </SectionCard>

                {!readOnly ? <AtendimentoConvertSaleCard atendimento={atendimento} /> : null}

                {/* 4. Nova nota + Histórico inicial + Linha do tempo compartilhada */}
                {!readOnly ? (
                  <SectionCard eyebrow="Registro" title="Nova nota" icon={MessageSquare}>
                    <textarea
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      rows={3}
                      aria-label="Texto da nova nota no histórico"
                      placeholder="Registre uma observação, follow-up ou contexto..."
                      className="min-h-20 w-full resize-y rounded-xl border border-[var(--att-border)] bg-[var(--att-surface)] px-3 py-2 text-sm leading-5 text-[var(--att-ink)] outline-none transition focus:border-[var(--att-primary)] focus:ring-2 focus:ring-[var(--att-primary)]/20"
                    />
                    <button
                      type="button"
                      disabled={!note.trim() || noteMutation.isPending}
                      onClick={() => noteMutation.mutate(note.trim())}
                      className="mt-2 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[var(--att-primary)] px-4 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[var(--att-primary-hover)] disabled:opacity-45"
                    >
                      <Send className="size-3.5" aria-hidden="true" />
                      {noteMutation.isPending ? "Registrando..." : "Adicionar ao histórico"}
                    </button>
                  </SectionCard>
                ) : null}

                {atendimento.historicoInicial?.trim() ? (
                  <section
                    aria-labelledby="initial-history-title"
                    className="rounded-2xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] p-4"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--att-primary)]">
                      Histórico inicial
                    </p>
                    <h3
                      id="initial-history-title"
                      className="mt-0.5 text-sm font-semibold text-[var(--att-ink)]"
                    >
                      Conversa do primeiro contato
                    </h3>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-5 text-[var(--att-ink)]">
                      {atendimento.historicoInicial}
                    </p>
                  </section>
                ) : null}

                <section aria-labelledby="history-title">
                  <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
                    <h3
                      id="history-title"
                      className="flex items-center gap-2 text-sm font-semibold text-[var(--att-ink)]"
                    >
                      <History className="size-4 text-[var(--att-primary)]" aria-hidden="true" />
                      Histórico estruturado
                    </h3>
                    <span className="rounded-lg border border-[var(--att-border)] bg-[var(--att-surface-elevated)] px-2 py-0.5 font-display text-xs font-semibold tabular-nums text-[var(--att-ink-secondary)]">
                      {historyQuery.isLoading ? (
                        <span className="op-skeleton" />
                      ) : (
                        (historyQuery.data?.length ?? "Indisponível")
                      )}
                    </span>
                  </div>
                  {!!atendimento.totalNovosContatos && (
                    <p className="mb-3 text-sm text-[var(--att-ink-secondary)]">
                      Novos contatos neste atendimento · {atendimento.totalNovosContatos}
                    </p>
                  )}
                  <HistoryTimeline
                    contactEventId={contactEventId}
                    events={historyQuery.data ?? []}
                    isLoading={historyQuery.isLoading}
                    isError={historyQuery.isError}
                  />
                </section>
              </div>
            </div>

            {readOnly ? null : (
              <div className="shrink-0 border-t border-[var(--att-border)] bg-[var(--att-surface-elevated)] px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:hidden">
                <button
                  type="button"
                  onClick={() => onEdit(atendimento)}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--att-primary)] px-4 text-sm font-semibold text-white"
                >
                  <Edit3 className="size-4" aria-hidden="true" />
                  Editar atendimento
                </button>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <AtendimentoActionsDialog
        kind={activeKind}
        atendimento={atendimento}
        brokerOptions={brokerOptions}
        open={activeKind !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setActiveKind(null);
        }}
        onSubmit={(payload) => onAction(payload, atendimento)}
      />

      <AlertDialog
        open={confirmAction !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setConfirmAction(null);
        }}
      >
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-lg font-semibold text-[var(--att-ink)]">
              Fechar atendimento?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-6 text-[var(--att-ink-secondary)]">
              O atendimento será movido para Fechamento e marcado como fechado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-[var(--att-primary)] text-white hover:bg-[var(--att-primary-hover)]"
              onClick={() => {
                void onCloseAttendance(atendimento);
                setConfirmAction(null);
              }}
            >
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function StageProgress({
  atendimento,
  pending,
  onPick,
}: {
  atendimento: Atendimento;
  pending: boolean;
  onPick: (stage: PipelineStage) => void;
}) {
  const currentIndex = ACTIVE_PIPELINE_STAGES.indexOf(atendimento.pipelineStage);
  return (
    <div className="mt-3 border-t border-[var(--att-border)]/75 pt-3">
      <p className="mb-2 text-xs font-semibold text-[var(--att-ink-secondary)]">Etapa no funil</p>
      <div className="att-progress">
        {ACTIVE_PIPELINE_STAGES.map((stage, index) => {
          const active = stage === atendimento.pipelineStage;
          const completed = currentIndex >= 0 && index < currentIndex;
          const ui = pipelineStageUi[stage];
          return (
            <button
              key={stage}
              type="button"
              disabled={pending}
              onClick={() => onPick(stage)}
              className={cn(
                "relative min-h-11 min-w-0 rounded-xl border p-2 text-left transition-colors duration-150",
                active
                  ? ui.badge
                  : completed
                    ? "border-[#267d53]/25 bg-[#eaf6ef] text-[#175538] dark:border-[#5cc490]/30 dark:bg-[#267d53]/15 dark:text-[#b5ebd0]"
                    : "border-[var(--att-border)] bg-[var(--att-surface)] text-[var(--att-ink-secondary)] hover:border-[var(--att-border-strong)] hover:text-[var(--att-ink)]",
              )}
              aria-current={active ? "step" : undefined}
            >
              <span className="flex items-center gap-2 text-xs font-medium">
                <StageIcon stage={stage} size={16} />
                {completed ? "Anterior" : active ? "Atual" : `Etapa ${ui.order}`}
              </span>
              <span className="mt-1 block text-[13px] font-semibold">
                {pipelineStageLabel(stage)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SectionCard({
  eyebrow,
  title,
  icon: Icon,
  children,
}: {
  eyebrow: string;
  title: string;
  icon: typeof Building2;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] p-4">
      <div className="mb-3 flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-lg bg-[var(--att-primary-soft)] text-[var(--att-primary)]">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--att-ink-secondary)]">
            {eyebrow}
          </p>
          <h3 className="text-sm font-semibold text-[var(--att-ink)]">{title}</h3>
        </div>
      </div>
      {children}
    </section>
  );
}

function DataPoint({
  label,
  wide = false,
  children,
}: {
  label: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-xl border border-[var(--att-border)]/80 bg-[var(--att-surface)] px-3 py-2",
        wide && "col-span-2",
      )}
    >
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--att-ink-secondary)]">
        {label}
      </dt>
      <dd className="mt-0.5 break-words text-xs font-semibold leading-4.5 text-[var(--att-ink)]">
        {children}
      </dd>
    </div>
  );
}

function ActionButton({
  icon: Icon,
  disabled,
  onClick,
  children,
}: {
  icon: typeof Edit3;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface)] px-3 text-left text-xs font-semibold leading-4 text-[var(--att-ink)] transition-colors duration-150 hover:border-[var(--att-primary)] hover:bg-[var(--att-primary-soft)] hover:text-[var(--att-primary)] disabled:opacity-45"
    >
      <Icon className="size-4 shrink-0 text-[var(--att-primary)]" aria-hidden="true" />
      {children}
    </button>
  );
}

function HistoryTimeline({
  events,
  contactEventId,
  isLoading,
  isError,
}: {
  events: AttendanceHistoryEvent[];
  contactEventId?: string;
  isLoading: boolean;
  isError: boolean;
}) {
  const items = useMemo(() => events, [events]);
  const target = useRef<HTMLLIElement>(null);
  const found = !!contactEventId && items.some((item) => item.id === contactEventId);
  useEffect(() => {
    if (!found) return;
    const frame = requestAnimationFrame(() => {
      target.current?.scrollIntoView({ block: "center", behavior: "instant" });
      target.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [found, contactEventId]);
  if (isLoading) {
    return (
      <div className="rounded-xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] p-5 text-center text-xs font-semibold text-[var(--att-ink-secondary)]">
        Carregando histórico...
      </div>
    );
  }
  if (isError) {
    return (
      <div className="rounded-xl border border-[var(--att-danger-border)] bg-[var(--att-danger-bg)] p-5 text-center text-xs font-semibold text-[var(--att-danger)]">
        Não foi possível carregar o histórico.
      </div>
    );
  }
  if (!items.length) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--att-border-strong)] bg-[var(--att-surface)] p-5 text-center text-xs font-semibold text-[var(--att-ink-secondary)]">
        Nenhum evento registrado ainda.
      </div>
    );
  }
  return (
    <ol className="relative space-y-2 border-l border-[var(--att-primary)]/25 pl-4">
      {items.map((event) => (
        <li
          key={event.id}
          className="relative"
          ref={event.id === contactEventId ? target : null}
          data-contact-event={event.eventType === "customer_recontact" || undefined}
          data-highlight={event.id === contactEventId || undefined}
          tabIndex={event.id === contactEventId ? -1 : undefined}
        >
          <span className="absolute -left-[21px] top-4 size-2.5 rounded-full bg-[var(--att-primary)] ring-4 ring-[var(--att-bg)]" />
          <article className="rounded-xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-md border border-[var(--att-primary)]/20 bg-[var(--att-primary-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--att-primary)]">
                {attendanceEventLabel(event.eventType)}
              </span>
              <time
                dateTime={event.createdAt}
                className="font-mono text-xs font-medium tabular-nums text-[var(--att-ink-secondary)]"
              >
                {event.eventType === "customer_recontact"
                  ? "Registro em " + contactWhen(event.createdAt)
                  : formatExactDateTime(event.createdAt)}
              </time>
            </div>
            <EventContents event={event} />
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--att-ink-secondary)]">
              <span>
                {event.actorName ? `por ${event.actorName}` : "responsável não identificado"}
              </span>
              <span aria-hidden="true">·</span>
              <span>origem {sourceLabel(event.source)}</span>
            </div>
          </article>
        </li>
      ))}
    </ol>
  );
}

function EventContents({ event }: { event: AttendanceHistoryEvent }) {
  if (event.eventType === "customer_recontact") {
    const result = contactEventSchema.safeParse(event.metadata);
    if (result.success) {
      const d = result.data;
      return (
        <div className="contact-history">
          <strong>
            {atendimentoOrigemLabel(d.channel)} · {contactWhen(d.contactedAt)} (Brasília)
          </strong>
          <p>{d.summary}</p>
          {d.requests && (
            <p>
              <b>Solicitações</b> · {d.requests}
            </p>
          )}
          {!!d.properties.length && (
            <div aria-label="Imóveis de interesse">
              {d.properties.map((p) => (
                <a key={p.id} href={`/imoveis/${p.id}`} target="_blank" rel="noopener noreferrer">
                  {p.code ?? p.title ?? "Imóvel"} ·{" "}
                  {p.brand === "cordial" ? "Cordial" : p.brand === "morar" ? "Morar" : "Ambas"} ↗
                </a>
              ))}
            </div>
          )}
          {d.historicalOnly > 0 && (
            <p>Somente no histórico por falta de vaga · {d.historicalOnly}</p>
          )}
        </div>
      );
    }
  }
  const data = event.metadata;
  if (
    event.eventType === "negotiation_origin" &&
    data &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    typeof data.reason === "string"
  ) {
    return <p className="my-2 text-sm">Justificativa · {data.reason}</p>;
  }
  return (
    <p className="mt-1.5 whitespace-pre-wrap text-sm leading-5 text-[var(--att-ink)]">
      {describeAttendanceHistoryEvent(event)}
    </p>
  );
}
function sourceLabel(source: string) {
  if (source === "crm") return "CRM";
  if (source === "trigger") return "sistema";
  if (source === "manual") return "manual";
  if (source === "backfill") return "migração";
  return source;
}

function contactPreferenceLabel(value: Atendimento["contatoPreferencial"]) {
  if (value === "ligacao") return "Ligação";
  if (value === "email") return "E-mail";
  return "WhatsApp";
}
