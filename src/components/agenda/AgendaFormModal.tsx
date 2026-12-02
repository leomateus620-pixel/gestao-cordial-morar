import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useDebouncedValue } from "@/hooks/useGlobalSearch";
import { usePropertyDetail } from "@/hooks/useImoveis";
import { listImoveis } from "@/lib/imoveis/imoveis.functions";
import { propertyLocalidade } from "@/types/property";
import {
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  Home,
  Phone,
  RefreshCcw,
  Save,
  Search,
  Trash2,
  UserRoundCheck,
  X,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { agendaTitleSuggestion, validateAgendaEvent } from "@/services/agenda";
import {
  agendaImobiliariaOptions,
  agendaPrioridadeOptions,
  agendaStatusOptions,
  agendaTipoOptions,
  type AgendaChecklistItem,
  type AgendaEvent,
  type AgendaEventInput,
  type AgendaGuest,
  type AgendaImobiliaria,
  type AgendaPrioridade,
  type AgendaStatus,
  type AgendaTipo,
} from "@/types/agenda";
import { agendaTipoLabel } from "@/types/agenda";
import { AgendaAttachments } from "@/components/agenda/AgendaAttachments";
import { cn } from "@/lib/utils";

type NamedOption = { id: string; nome: string };

type FormState = {
  tipo: AgendaTipo;
  titulo: string;
  descricao: string;
  data: string;
  horaInicio: string;
  
  status: AgendaStatus;
  prioridade: AgendaPrioridade;
  clienteId: string;
  atendimentoId: string;
  imovelId: string;
  imovelNome: string;
  imovelEndereco: string;
  imovelDescricao: string;
  imobiliaria: AgendaImobiliaria;
  responsavelPrincipalId: string;
  participantesIds: string[];
  participanteOutro: string;
  observacoes: string;
  checklist: AgendaChecklistItem[];
  convidados: AgendaGuest[];
  convidadoEmailInput: string;
  convidadoNomeInput: string;
};

const checklistSeed = ["Confirmar com o cliente", "Enviar endereço", "Levar documentos"];

const STEPS = ["Tipo e título", "Data e horário", "Imóvel", "Responsáveis"];

/** Resumo legível do compromisso: tipo · horário · imóvel/local · responsável. */
function contextSummary(form: FormState, responsibleName: string): string {
  const [year, month, day] = form.data.split("-");
  const quando =
    year && month && day ? `${day}/${month} às ${form.horaInicio || "--:--"}` : form.horaInicio;
  const onde = form.imovelNome || form.imovelDescricao || form.imovelEndereco;
  return [agendaTipoLabel[form.tipo], quando, onde, responsibleName].filter(Boolean).join(" · ");
}

export function AgendaFormModal({
  open,
  event,
  onOpenChange,
  onSubmit,
  onDelete,
  canEdit,
  clients,
  people,
  currentUser,
}: {
  open: boolean;
  event?: AgendaEvent;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: AgendaEventInput) => void;
  onDelete?: (event: AgendaEvent) => Promise<void> | void;
  canEdit: boolean;
  clients: NamedOption[];
  people: NamedOption[];
  currentUser?: NamedOption;
}) {
  const [form, setForm] = useState<FormState>(() => initialForm(undefined, currentUser));
  const [errors, setErrors] = useState<ReturnType<typeof validateAgendaEvent>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mounted, setMounted] = useState(open);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [imovelBusca, setImovelBusca] = useState("");
  const [pessoaBusca, setPessoaBusca] = useState("");

  const searchImoveis = useServerFn(listImoveis);
  const termoImovel = useDebouncedValue(imovelBusca.trim(), 300);
  const imoveisQuery = useQuery({
    queryKey: ["agenda", "imoveis-busca", termoImovel],
    queryFn: () => searchImoveis({
        data: { search: termoImovel, pageSize: 8, sort: "recentes", situacao: "disponiveis" },
      }),
    enabled: open && termoImovel.length >= 2,
    staleTime: 30_000,
  });
  const imovelSelecionado = usePropertyDetail(form.imovelId || undefined).data;

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
    }
  }, [open]);

  const hydratedForm = useRef<string | null>(null);
  useEffect(() => {
    if (!open) { hydratedForm.current = null; return; }
    const key = event?.id ?? "novo";
    if (hydratedForm.current === key) return;
    hydratedForm.current = key;
    setForm(initialForm(event, currentUser));
    setErrors({});
    setConfirmingDelete(false);
    setSubmitError(null);
    setImovelBusca("");
    setPessoaBusca("");
  }, [currentUser, event, open]);

  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  useEffect(() => {
    if (!open && mounted && !closing) {
      setClosing(true);
      const timer = window.setTimeout(() => setMounted(false), 200);
      return () => window.clearTimeout(timer);
    }
  }, [open, mounted, closing]);

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    function onKey(keyEvent: KeyboardEvent) {
      if (keyEvent.key === "Escape") requestClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const selectedClient = clients.find((client) => client.id === form.clienteId);
  const responsibleName =
    people.find((person) => person.id === form.responsavelPrincipalId)?.nome ??
    currentUser?.nome ??
    event?.responsavelPrincipalNome ??
    "Você";
  const hasErrors = Object.keys(errors).length > 0;
  const isEditing = Boolean(event);

  const selectedParticipants = useMemo(
    () => people.filter((person) => form.participantesIds.includes(person.id)),
    [form.participantesIds, people],
  );

  const pessoasFiltradas = people.filter((person) =>
    normalize(person.nome).includes(normalize(pessoaBusca)),
  );

  if (!mounted || typeof document === "undefined") return null;

  function requestClose() {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => onOpenChange(false), 170);
  }

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateType(tipo: AgendaTipo) {
    setForm((current) => {
      const currentSuggestion = agendaTitleSuggestion(
        current.tipo,
        selectedClient?.nome,
        current.imovelNome || current.imovelDescricao,
      );
      const nextSuggestion = agendaTitleSuggestion(
        tipo,
        selectedClient?.nome,
        current.imovelNome || current.imovelDescricao,
      );
      return {
        ...current,
        tipo,
        titulo:
          !isEditing && (!current.titulo.trim() || current.titulo === currentSuggestion)
            ? nextSuggestion
            : current.titulo,
      };
    });
  }

  function selectProperty(
    id: string,
    item: {
      tipo: string | null;
      bairro: string | null;
      codigoCordial: string | null;
      codigoMorar: string | null;
      codigo: string | null;
      localizacaoExibida: string | null;
    },
  ) {
    const nome =
      [item.codigoCordial, item.codigoMorar].filter(Boolean).join(" / ") || item.codigo || "";
    setForm((current) => ({
      ...current,
      imovelId: id,
      imovelNome: [nome, item.tipo, item.bairro].filter(Boolean).join(" · "),
      imovelEndereco: current.imovelEndereco || item.localizacaoExibida || "",
    }));
    setImovelBusca("");
  }

  function clearProperty() {
    setForm((current) => ({ ...current, imovelId: "", imovelNome: "" }));
  }

  function toggleParticipant(userId: string) {
    setForm((current) => ({
      ...current,
      participantesIds: current.participantesIds.includes(userId)
        ? current.participantesIds.filter((id) => id !== userId)
        : [...current.participantesIds, userId],
    }));
  }

  async function submit(submitEvent: FormEvent) {
    submitEvent.preventDefault();
    if (!canEdit) return;
    const input = buildInput(form, selectedClient, responsibleName, selectedParticipants);
    const validation = validateAgendaEvent(input);
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    setSaving(true);
    setSubmitError(null);
    try {
      await Promise.resolve(onSubmit(input));
      requestClose();
    } catch (error) {
      // mantém o formulário aberto e mostra o motivo real da falha
      setSubmitError(
        error instanceof Error && error.message
          ? error.message
          : "Não foi possível salvar o compromisso. Tente novamente.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!event || !onDelete || deleting) return;
    setDeleting(true);
    setSubmitError(null);
    try {
      await Promise.resolve(onDelete(event));
      setConfirmingDelete(false);
      requestClose();
    } catch (error) {
      setSubmitError(
        error instanceof Error && error.message
          ? error.message
          : "Não foi possível excluir o compromisso. Tente novamente.",
      );
    } finally {
      setDeleting(false);
    }
  }

  return createPortal(
    <div
      className={cn(
        "agenda-modal-backdrop fixed inset-0 z-50 flex items-end justify-center bg-stone-950/52 p-0 sm:items-center sm:p-5 sm:bg-stone-950/34 sm:backdrop-blur-sm",
        closing && "agenda-modal-backdrop--closing",
      )}
    >
      <button
        type="button"
        aria-label="Fechar compromisso"
        className="absolute inset-0 cursor-default"
        onClick={requestClose}
      />

      <form
        onSubmit={submit}
        className={cn(
          "agenda-form-modal relative flex h-dvh max-h-dvh w-full flex-col overflow-hidden border border-white/65 bg-background shadow-2xl shadow-stone-950/25",
          "sm:h-auto sm:max-h-[92vh] sm:max-w-[920px] sm:rounded-[2rem] sm:bg-background/96 sm:backdrop-blur-xl",
          closing && "agenda-form-modal--closing",
        )}
      >
        <header className="border-b border-white/55 bg-white/62 px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.2em] text-teal-800/70 sm:text-[10px]">
                <span className="size-2 rounded-full bg-orange-400 shadow-[0_0_18px_rgba(251,146,60,0.6)]" />
                {isEditing ? "Detalhe operacional" : "Central de compromissos"}
              </div>
              <h2 className="mt-1 text-lg font-semibold tracking-tight sm:text-xl">
                {isEditing ? "Editar compromisso" : "Novo compromisso"}
              </h2>
              <p className="mt-1 hidden max-w-2xl text-xs leading-5 text-foreground/58 sm:block">
                Preencha o essencial: horário, imóvel e quem participa. Os lembretes são automáticos
                (1 dia, 1 hora e 30 minutos antes).
              </p>
              <p className="mt-1.5 truncate text-[11px] font-semibold text-teal-900/80">
                {contextSummary(form, responsibleName)}
              </p>
            </div>
            <button
              type="button"
              aria-label="Fechar"
              onClick={requestClose}
              className="grid size-10 shrink-0 place-items-center rounded-full bg-white/72 text-foreground/65 shadow-sm transition hover:text-foreground active:scale-95"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto sm:mt-4">
            {(isEditing ? [...STEPS, "Anexos"] : STEPS).map((section, index) => (
              <span
                key={section}
                className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/65 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.08em] text-foreground/55"
              >
                <span className="grid size-4 place-items-center rounded-full bg-teal-700 text-[8px] text-white">
                  {index + 1}
                </span>
                {section}
              </span>
            ))}
          </div>
        </header>

        <div className="no-scrollbar flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {!canEdit && (
            <div className="mb-4 flex items-start gap-2 rounded-2xl border border-amber-500/20 bg-amber-500/9 px-4 py-3 text-xs text-amber-900">
              <CircleAlert className="mt-0.5 size-4 shrink-0" />
              Somente administradores, o criador, o responsável ou um participante podem editar este
              compromisso.
            </div>
          )}
          {hasErrors && (
            <div className="mb-4 rounded-2xl border border-destructive/20 bg-destructive/8 px-4 py-3 text-xs font-medium text-destructive">
              Revise os campos destacados antes de salvar.
            </div>
          )}

          <fieldset disabled={!canEdit} className="grid gap-4 lg:grid-cols-2 disabled:opacity-75">
            <FormSection
              step="1"
              title="Tipo e título"
              description="Defina o objetivo do compromisso e dê contexto para a equipe."
            >
              <Field label="Tipo de compromisso">
                <select
                  value={form.tipo}
                  onChange={(inputEvent) => updateType(inputEvent.target.value as AgendaTipo)}
                  className={inputClass()}
                >
                  {agendaTipoOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Título" error={errors.titulo}>
                <input
                  value={form.titulo}
                  onChange={(inputEvent) => update("titulo", inputEvent.target.value)}
                  className={inputClass(errors.titulo)}
                  placeholder="Ex.: Visita ao imóvel do Centro"
                  required
                />
              </Field>
              <Field label="Descrição curta">
                <textarea
                  value={form.descricao}
                  onChange={(inputEvent) => update("descricao", inputEvent.target.value)}
                  className={cn(inputClass(), "min-h-20 resize-none leading-5")}
                  placeholder="Objetivo e contexto rápido para quem participar."
                />
              </Field>
            </FormSection>

            <FormSection
              step="2"
              title="Data e horário"
              description="Informe a data e a hora de início. Avisamos você 1 hora antes."
            >
              <Field label="Data" error={errors.inicio}>
                <input
                  type="date"
                  value={form.data}
                  onChange={(inputEvent) => update("data", inputEvent.target.value)}
                  className={inputClass(errors.inicio)}
                  required
                />
              </Field>
              <Field label="Início" error={errors.inicio}>
                <input
                  type="time"
                  value={form.horaInicio}
                  onChange={(inputEvent) => update("horaInicio", inputEvent.target.value)}
                  className={inputClass(errors.inicio)}
                  required
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Status">
                  <select
                    value={form.status}
                    onChange={(inputEvent) =>
                      update("status", inputEvent.target.value as AgendaStatus)
                    }
                    className={inputClass()}
                  >
                    {agendaStatusOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Prioridade">
                  <select
                    value={form.prioridade}
                    onChange={(inputEvent) =>
                      update("prioridade", inputEvent.target.value as AgendaPrioridade)
                    }
                    className={inputClass()}
                  >
                    {agendaPrioridadeOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </FormSection>

            <FormSection
              step="3"
              title="Imóvel"
              description="Busque pelo código Cordial/Morar, bairro ou tipo. O proprietário aparece automaticamente."
            >
              {form.imovelId && imovelSelecionado ? (
                <div className="rounded-2xl border border-white/65 bg-white/62 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {imovelSelecionado.tipo ?? "Imóvel"}
                        {imovelSelecionado.bairro ? ` · ${imovelSelecionado.bairro}` : ""}
                      </p>
                      <p className="mt-0.5 text-[11px] text-foreground/58">
                        {[
                          imovelSelecionado.codigoCordial
                            ? `Cordial ${imovelSelecionado.codigoCordial}`
                            : null,
                          imovelSelecionado.codigoMorar
                            ? `Morar ${imovelSelecionado.codigoMorar}`
                            : null,
                          propertyLocalidade(imovelSelecionado),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {form.imovelEndereco && (
                        <p className="mt-1 text-[11px] text-foreground/58">{form.imovelEndereco}</p>
                      )}
                      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-teal-900">
                        <span className="inline-flex items-center gap-1">
                          <UserRoundCheck className="size-3.5 text-teal-700" />
                          Proprietário: {imovelSelecionado.proprietarioNome ?? "não informado"}
                        </span>
                        {imovelSelecionado.proprietarioTelefone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="size-3.5 text-teal-700" />
                            {imovelSelecionado.proprietarioTelefone}
                          </span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => clearProperty()}
                      className="shrink-0 rounded-full bg-white/80 px-3 py-1.5 text-[11px] font-semibold text-foreground/65 transition hover:text-foreground"
                    >
                      Trocar
                    </button>
                  </div>
                </div>
              ) : (
                <Field label="Buscar imóvel por código, bairro ou tipo">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground/35" />
                    <input
                      value={imovelBusca}
                      onChange={(inputEvent) => setImovelBusca(inputEvent.target.value)}
                      className={cn(inputClass(), "pl-9")}
                      placeholder="Ex.: 4340607, Centro, apartamento"
                    />
                  </div>
                  <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    {termoImovel.length < 2 ? (
                      <p className="text-[11px] leading-5 text-foreground/52">
                        Digite ao menos 2 caracteres para buscar no menu Imóveis. Compromissos
                        internos podem ficar sem imóvel.
                      </p>
                    ) : imoveisQuery.isLoading ? (
                      <p className="text-[11px] text-foreground/52">Buscando imóveis...</p>
                    ) : (imoveisQuery.data?.items.length ?? 0) === 0 ? (
                      <p className="text-[11px] text-foreground/52">Nenhum imóvel encontrado.</p>
                    ) : (
                      imoveisQuery.data?.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => selectProperty(item.id, item)}
                          className="flex w-full items-center gap-3 rounded-2xl bg-white/62 px-3 py-2 text-left ring-1 ring-white/65 transition hover:bg-white/85"
                        >
                          <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-teal-700/10">
                            {item.coverUrl ? (
                              <img
                                src={item.coverUrl}
                                alt=""
                                className="size-full object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <Home className="size-4 text-teal-700" />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-semibold text-foreground/85">
                              {[item.codigoCordial, item.codigoMorar].filter(Boolean).join(" / ") ||
                                item.codigo ||
                                "Sem código"}
                              {item.tipo ? ` · ${item.tipo}` : ""}
                            </span>
                            <span className="block truncate text-[11px] text-foreground/55">
                              {propertyLocalidade(item) ?? "Localização não informada"}
                            </span>
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </Field>
              )}
              <Field label="Endereço / local do compromisso">
                <input
                  value={form.imovelEndereco}
                  onChange={(inputEvent) => update("imovelEndereco", inputEvent.target.value)}
                  className={inputClass()}
                  placeholder="Rua, número, bairro ou ponto de encontro"
                />
              </Field>
              <Field label="Imobiliária">
                <select
                  value={form.imobiliaria}
                  onChange={(inputEvent) =>
                    update("imobiliaria", inputEvent.target.value as AgendaImobiliaria)
                  }
                  className={inputClass()}
                >
                  {agendaImobiliariaOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
            </FormSection>

            <FormSection
              step="4"
              title="Responsáveis"
              description="O responsável principal é quem está criando o compromisso."
            >
              <Field label="Responsável principal">
                <div className="flex items-center gap-2 rounded-2xl border border-white/65 bg-white/60 px-3 py-3 text-sm font-medium text-foreground/75">
                  <UserRoundCheck className="size-4 text-teal-700" />
                  {responsibleName}
                </div>
              </Field>
              <Field label="Quem mais participa">
                {selectedParticipants.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {selectedParticipants.map((person) => (
                      <span
                        key={person.id}
                        className="inline-flex items-center gap-1.5 rounded-full bg-teal-700/10 px-3 py-1.5 text-[11px] font-semibold text-teal-900"
                      >
                        {person.nome}
                        <button
                          type="button"
                          onClick={() => toggleParticipant(person.id)}
                          aria-label={`Remover ${person.nome}`}
                          className="text-teal-900/50 transition hover:text-rose-600"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground/35" />
                  <input
                    value={pessoaBusca}
                    onChange={(inputEvent) => setPessoaBusca(inputEvent.target.value)}
                    className={cn(inputClass(), "pl-9")}
                    placeholder="Buscar pessoa pelo nome"
                  />
                </div>
                <div className="mt-2 max-h-52 space-y-1 overflow-y-auto pr-1">
                  {pessoasFiltradas.length === 0 ? (
                    <p className="text-[11px] text-foreground/52">Nenhuma pessoa encontrada.</p>
                  ) : (
                    pessoasFiltradas.map((person) => (
                      <label
                        key={person.id}
                        className="flex items-center gap-2 rounded-2xl bg-white/55 px-3 py-2.5 text-xs font-medium text-foreground/68 ring-1 ring-white/65"
                      >
                        <Checkbox
                          checked={form.participantesIds.includes(person.id)}
                          onCheckedChange={() => toggleParticipant(person.id)}
                        />
                        <span className="truncate">{person.nome}</span>
                      </label>
                    ))
                  )}
                </div>
              </Field>
              <Field label="Outro acompanhante">
                <input
                  value={form.participanteOutro}
                  onChange={(inputEvent) => update("participanteOutro", inputEvent.target.value)}
                  className={inputClass()}
                  placeholder="Nome de participante externo"
                />
              </Field>
            </FormSection>
          </fieldset>

          {isEditing && event && (
            <div className="mt-4">
              <FormSection
                step="5"
                title="Anexos"
                description="Fotos e links deste compromisso, para consulta da equipe."
              >
                <AgendaAttachments eventId={event.id} canEdit={canEdit} />
              </FormSection>
            </div>
          )}

          {!isEditing && (
            <p className="mt-4 rounded-2xl bg-white/55 px-4 py-3 text-[11px] text-foreground/55">
              Salve o compromisso para anexar fotos e links.
            </p>
          )}
        </div>

        {submitError && (
          <div
            role="alert"
            className="border-t border-rose-200/70 bg-rose-50/90 px-4 py-2.5 text-xs font-medium text-rose-800 sm:px-6"
          >
            {submitError}
          </div>
        )}

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/60 bg-white/68 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={requestClose}
              className="rounded-2xl bg-white/80 px-4 py-3 text-sm font-semibold text-foreground/70 shadow-sm transition hover:text-foreground active:scale-[0.98]"
            >
              {canEdit ? "Cancelar" : "Fechar"}
            </button>
            {isEditing && canEdit && (
              <div className="flex flex-wrap items-center gap-1.5">
                <QuickAction
                  label="Concluir"
                  icon={Check}
                  onClick={() => update("status", "concluido")}
                  active={form.status === "concluido"}
                />
                <QuickAction
                  label="Reagendar"
                  icon={RefreshCcw}
                  onClick={() => update("status", "reagendado")}
                  active={form.status === "reagendado"}
                />
                <QuickAction
                  label="Cancelar"
                  icon={X}
                  onClick={() => update("status", "cancelado")}
                  active={form.status === "cancelado"}
                  danger
                />
              </div>
            )}
            {isEditing && canEdit && onDelete && (
              <div className="flex flex-wrap items-center gap-1.5">
                {confirmingDelete ? (
                  <>
                    <span className="text-[11px] font-semibold text-rose-700">
                      Excluir e remover do Google Agenda?
                    </span>
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={deleting}
                      className="inline-flex items-center gap-1.5 rounded-2xl bg-rose-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-rose-700 active:scale-[0.98] disabled:opacity-70"
                    >
                      <Trash2 className="size-3.5" />
                      {deleting ? "Excluindo..." : "Confirmar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(false)}
                      disabled={deleting}
                      className="rounded-2xl bg-white/80 px-3 py-2 text-xs font-semibold text-foreground/65 transition hover:text-foreground active:scale-[0.98]"
                    >
                      Manter
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    className="inline-flex items-center gap-1.5 rounded-2xl bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-700 ring-1 ring-rose-600/15 transition hover:bg-rose-500/16 active:scale-[0.98]"
                  >
                    <Trash2 className="size-3.5" />
                    Excluir
                  </button>
                )}
              </div>
            )}
          </div>
          {canEdit && (
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 rounded-2xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-teal-900/20 transition hover:bg-teal-800 active:scale-[0.98] disabled:opacity-70"
            >
              {saving ? "Salvando..." : "Salvar compromisso"}
              {saving ? (
                <Clock3 className="size-4 animate-pulse" />
              ) : isEditing ? (
                <Save className="size-4" />
              ) : (
                <ChevronRight className="size-4" />
              )}
            </button>
          )}
        </footer>
      </form>
    </div>,
    document.body,
  );
}

function buildInput(
  form: FormState,
  client: NamedOption | undefined,
  responsibleName: string,
  participants: NamedOption[],
): AgendaEventInput {
  const inicio = localToIso(form.data, form.horaInicio);
  // O formulário pede apenas o início; a duração padrão de 1 hora é derivada aqui.
  const fim = addMinutesIso(inicio, 60);
  const customParticipant = form.participanteOutro.trim();

  return {
    titulo: form.titulo.trim(),
    descricao: optional(form.descricao),
    tipo: form.tipo,
    status: form.status,
    prioridade: form.prioridade,
    inicio,
    fim,
    duracaoMin: Math.max(1, minutesBetween(inicio, fim)),
    diaInteiro: false,
    repeticao: "nao",
    imobiliaria: form.imobiliaria,
    clienteId: optional(form.clienteId),
    clienteNome: client?.nome,
    atendimentoId: optional(form.atendimentoId),
    imovelId: optional(form.imovelId),
    imovelNome: optional(form.imovelNome),
    imovelEndereco: optional(form.imovelEndereco),
    imovelDescricao: optional(form.imovelDescricao) ?? optional(form.imovelNome),
    local: optional(form.imovelEndereco),
    responsavelPrincipalId: optional(form.responsavelPrincipalId),
    responsavelPrincipalNome: responsibleName,
    participantes: [
      ...participants.map((participant) => ({
        userId: participant.id,
        nome: participant.nome,
        papel: "acompanhante" as const,
      })),
      ...(customParticipant
        ? [
            {
              userId: `externo-${Date.now()}`,
              nome: customParticipant,
              papel: "participante" as const,
            },
          ]
        : []),
    ],
    // Lembretes são criados automaticamente pelo banco (1 dia, 1 hora e 30 min antes).
    lembretes: [],
    checklist: form.checklist
      .filter((item) => item.label.trim())
      .map((item) => ({ ...item, label: item.label.trim() })),
    observacoes: optional(form.observacoes),
    convidados: form.convidados.map((guest) => ({
      email: guest.email.trim().toLowerCase(),
      nome: guest.nome?.trim() || undefined,
      responseStatus: guest.responseStatus ?? "needsAction",
    })),
    googleCalendarSyncStatus: "preparado",
  };
}

function initialForm(event: AgendaEvent | undefined, currentUser?: NamedOption): FormState {
  const start = event ? new Date(event.inicio) : nextRoundedHour();
  
  const customParticipants =
    event?.participantes
      .filter((participant) => participant.userId.startsWith("externo-"))
      .map((participant) => participant.nome)
      .join(", ") ?? "";
  return {
    tipo: event?.tipo ?? "visita",
    titulo: event?.titulo ?? "",
    descricao: event?.descricao ?? "",
    data: localDate(start),
    horaInicio: localTime(start),
    
    status: event?.status ?? "agendado",
    prioridade: event?.prioridade ?? "media",
    clienteId: event?.clienteId ?? "",
    atendimentoId: event?.atendimentoId ?? "",
    imovelId: event?.imovelId ?? "",
    imovelNome: event?.imovelNome ?? "",
    imovelEndereco: event?.imovelEndereco ?? event?.local ?? "",
    imovelDescricao: event?.imovelDescricao ?? "",
    imobiliaria: event?.imobiliaria ?? "cordial",
    responsavelPrincipalId: event?.responsavelPrincipalId ?? currentUser?.id ?? "",
    participantesIds:
      event?.participantes
        .filter((participant) => !participant.userId.startsWith("externo-"))
        .map((participant) => participant.userId) ?? [],
    participanteOutro: customParticipants,
    observacoes: event?.observacoes ?? "",
    checklist: event?.checklist.length
      ? event.checklist.map((item) => ({ ...item }))
      : checklistSeed.map((label, index) => ({ id: `check-${index}`, label, done: false })),
    convidados: event?.convidados ? event.convidados.map((guest) => ({ ...guest })) : [],
    convidadoEmailInput: "",
    convidadoNomeInput: "",
  };
}

function FormSection({
  step,
  title,
  description,
  children,
  className,
}: {
  step: string;
  title: string;
  description: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-3xl border border-white/55 bg-white/42 p-4 shadow-sm shadow-stone-950/5",
        className,
      )}
    >
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-2xl bg-teal-700 text-xs font-bold text-white shadow-md shadow-teal-900/15">
          {step}
        </span>
        <div>
          <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
          <p className="mt-0.5 text-[11px] leading-5 text-foreground/52">{description}</p>
        </div>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-foreground/52">
        {label}
        {error && <span className="normal-case tracking-normal text-destructive">{error}</span>}
      </span>
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

function QuickAction({
  label,
  icon: Icon,
  onClick,
  active,
  danger,
}: {
  label: string;
  icon: typeof Check;
  onClick: () => void;
  active: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[10px] font-semibold transition",
        active
          ? danger
            ? "bg-rose-600 text-white"
            : "bg-teal-700 text-white"
          : "bg-white/70 text-foreground/55 hover:text-foreground",
      )}
    >
      <Icon className="size-3" />
      {label}
    </button>
  );
}

function inputClass(error?: string) {
  return cn(
    "w-full rounded-2xl border bg-white/74 px-3 py-3 text-sm text-foreground outline-none transition disabled:cursor-not-allowed",
    "placeholder:text-foreground/35 focus:border-teal-700/45 focus:ring-4 focus:ring-teal-700/10",
    error ? "border-destructive/35" : "border-white/65",
  );
}

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function nextRoundedHour() {
  const date = new Date();
  date.setMinutes(0, 0, 0);
  date.setHours(date.getHours() + 1);
  return date;
}

function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function localTime(date: Date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function localToIso(date: string, time: string) {
  const value = new Date(`${date}T${time || "00:00"}:00`);
  return Number.isNaN(value.getTime()) ? "" : value.toISOString();
}

function minutesBetween(start: string, end: string) {
  return Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60_000);
}

function addMinutesIso(start: string, minutes: number) {
  return new Date(new Date(start).getTime() + minutes * 60_000).toISOString();
}

function optional(value: string) {
  const trimmed = value.trim();
  return trimmed || undefined;
}
