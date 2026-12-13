import { retryRead } from "@/lib/net/retry-read";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ChevronRight, Trash2, UserCheck, X } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { findExistingAttendanceByContact } from "@/lib/attendances/attendances.functions";
import {
  isOnlyStaleHistory,
  isOpenMatch,
  openOwnedMatch,
  phoneKey,
  type ContactMatch,
} from "@/lib/attendances/duplicate-detection";
import { canManageAttendanceAssignments } from "@/lib/access-control";
import {
  pipelineStageLabel,
  atendimentoStatusLabel,
  atendimentoImobiliariaLabel,
} from "@/types/atendimento";
import * as Dialog from "@radix-ui/react-dialog";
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
import { lazy, Suspense } from "react";
import { checkAttendanceProperties } from "@/lib/attendances/property-options.functions";
import {
  asPropertySelection,
  propertyChoices,
  selectedPropertyKey,
  type PropertySelection,
} from "@/lib/attendances/linked-property-selection";
import { propertyCodeLabel, useAttendancePropertyLinks } from "./AttendancePropertyCards";
const AttendancePropertyPicker = lazy(() => import("./AttendancePropertyPicker"));
import { useSession } from "@/lib/auth-mock";
import { brokerCanServeAgency, type ScopedBrokerOption } from "@/lib/attendances/broker-scope";
import {
  formatCurrencyBR,
  formatPhoneBR,
  parseCurrencyBR,
  validateAtendimentoInput,
  type AtendimentoValidationResult,
} from "@/services/atendimentos";
import {
  atendimentoContatoOptions,
  atendimentoDormitoriosOptions,
  atendimentoFinalidadeOptions,
  atendimentoImobiliariaOptions,
  atendimentoFonteProspeccaoOptions,
  atendimentoOrigemOptions,
  atendimentoPrioridadeOptions,
  atendimentoProximoPassoOptions,
  atendimentoStatusOptions,
  atendimentoTipoImovelOptions,
  pipelineStageOptions,
  type Atendimento,
  type AtendimentoCreateInput,
  type AtendimentoFinalidade,
  type AtendimentoStatus,
  type FonteProspeccao,
  type ContatoPreferencialAtendimento,
  type DormitoriosAtendimento,
  type ImobiliariaAtendimento,
  type OrigemLeadAtendimento,
  type PrioridadeAtendimento,
  type ProximoPassoAtendimento,
  type PipelineStage,
  type TipoImovelInteresse,
} from "@/types/atendimento";
import { statusToPipelineStage } from "@/types/atendimento";
import { requestsAttendanceVisit } from "@/lib/atendimentos/visit-intent";
import { cn } from "@/lib/utils";

type FormState = {
  clienteId: string;
  clienteNome: string;
  telefone: string;
  email: string;
  contatoPreferencial: ContatoPreferencialAtendimento;
  origem: OrigemLeadAtendimento;
  fonteProspeccao: "" | FonteProspeccao;
  imobiliaria: ImobiliariaAtendimento;
  corretorId: string;
  prioridade: PrioridadeAtendimento;
  status: AtendimentoStatus;
  pipelineStage: PipelineStage;
  finalidade: AtendimentoFinalidade;
  tipoImovel: TipoImovelInteresse;
  dormitorios: DormitoriosAtendimento;
  bairroInteresse: string;
  orcamentoMin: string;
  orcamentoMax: string;
  interesseDescricao: string;
  proximoRetornoData: string;
  proximoRetornoHora: string;
  proximoPasso: "" | ProximoPassoAtendimento;
  observacoes: string;
  historicoInicial: string;
  motivoPerda: string;
};

const initialForm: FormState = {
  clienteId: "",
  clienteNome: "",
  telefone: "",
  email: "",
  contatoPreferencial: "whatsapp",
  origem: "whatsapp",
  fonteProspeccao: "",
  imobiliaria: "cordial",
  corretorId: "a_definir",
  prioridade: "media",
  status: "novo",
  pipelineStage: "primeiro_contato",
  finalidade: "compra",
  tipoImovel: "apartamento",
  dormitorios: "nao_aplica",
  bairroInteresse: "",
  orcamentoMin: "",
  orcamentoMax: "",
  interesseDescricao: "",
  proximoRetornoData: "",
  proximoRetornoHora: "",
  proximoPasso: "",
  observacoes: "",
  historicoInicial: "",
  motivoPerda: "",
};

const sections = ["Entrada", "Interesse", "Operação", "Próximo passo"] as const;

function buildProximoRetornoIso(data: string, hora: string): string | undefined {
  if (!data) return undefined;
  const dateMatch = data.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateMatch) return undefined;
  const [, y, m, d] = dateMatch;
  const timeMatch = (hora || "09:00").match(/^(\d{1,2}):(\d{2})$/);
  const hh = timeMatch ? Number(timeMatch[1]) : 9;
  const mm = timeMatch ? Number(timeMatch[2]) : 0;
  // Local-time construction avoids the UTC midnight shift that flips the day in BRT.
  const local = new Date(Number(y), Number(m) - 1, Number(d), hh, mm, 0, 0);
  if (Number.isNaN(local.getTime())) return undefined;
  return local.toISOString();
}

export function AtendimentoFormModal({
  open,
  onOpenChange,
  onSubmit,
  initialValue,
  brokerOptions = [],
  presetTrack,
  onDelete,
  canDelete = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: AtendimentoCreateInput) => void | Promise<void>;
  initialValue?: Atendimento | null;
  brokerOptions?: ScopedBrokerOption[];
  presetTrack?: "venda" | "aluguel";
  onDelete?: () => void | Promise<void>;
  canDelete?: boolean;
}) {
  const navigate = useNavigate();
  const initialRef = useRef(initialValue);
  const recordId = initialValue?.id;
  const currentUser = useSession();
  const [form, setForm] = useState<FormState>(() => formFromAtendimento(initialValue));
  const eligibleBrokers = brokerOptions.filter((broker) =>
    brokerCanServeAgency(broker, form.imobiliaria),
  );
  const hiddenBrokersCount = brokerOptions.length - eligibleBrokers.length;
  const sortedBrokerOptions = eligibleBrokers
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .map((broker) => ({
      id: broker.id,
      label: currentUser?.id === broker.id ? `${broker.nome} (você)` : broker.nome,
    }))
    .concat({ id: "a_definir", label: "A definir" });

  const [selection, setSelection] = useState<PropertySelection[] | null>(null);
  const [propertyNotice, setPropertyNotice] = useState("");
  const [checkingContext, setCheckingContext] = useState(false);
  const contextRequest = useRef(0);
  const contextInFlight = useRef(false);
  const saved = useAttendancePropertyLinks(recordId, initialRef.current?.atualizadoEm, open);
  const expectedLinks = useRef<string[] | null>(null);
  const selected = selection ?? asPropertySelection(saved.data ?? []);

  function changeSelection(next: PropertySelection[]) {
    expectedLinks.current ??= (saved.data ?? []).map((link) => link.linkId);
    setSelection(next);
  }
  const [matches, setMatches] = useState<ContactMatch[]>([]);
  const [matchError, setMatchError] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [dupNotice, setDupNotice] = useState<string | null>(null);
  const canReassign = canManageAttendanceAssignments(currentUser);
  const isNew = !initialValue;
  const owned = openOwnedMatch(matches);
  const lookupKey = `${phoneKey(form.telefone) ?? ""}|${form.email.trim().toLowerCase()}`;
  const [validation, setValidation] = useState<AtendimentoValidationResult["errors"]>({});
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const origin = useRef<HTMLElement | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const requestClose = () => {
    if (!saving && !deleting) onOpenChange(false);
  };

  // Pin the edit opened by the user. A background refresh of the board must not reset their form.
  const latestRecord = useRef(initialValue);
  latestRecord.current = initialValue;
  useEffect(() => {
    if (!open) return;
    initialRef.current = latestRecord.current;
    const base = formFromAtendimento(initialRef.current);
    setSelection(null);
    expectedLinks.current = null;
    contextInFlight.current = false;
    setCheckingContext(false);
    setPropertyNotice("");
    // Um registro reaberto conserva a modalidade e seus vínculos.
    if (presetTrack && !initialRef.current) {
      base.finalidade = presetTrack === "aluguel" ? "aluguel" : "compra";
    }
    setForm(base);
    setValidation({});
    return () => {
      contextRequest.current += 1;
    };
  }, [recordId, open, presetTrack]);

  // Lookup automático (debounce ~400ms) de cliente já cadastrado — só em novo cadastro.
  useEffect(() => {
    if (!open || !isNew) return;
    const [key, email] = lookupKey.split("|");
    if (!key && !email.includes("@")) {
      setMatches([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const result = await retryRead(() =>
          findExistingAttendanceByContact({
            data: { phone: form.telefone, email: email.includes("@") ? email : undefined },
          }),
        );
        if (cancelled) return;
        setMatchError(false);
        setMatches(result);
        setAcknowledged(false);
        setDupNotice(null);
        const top = openOwnedMatch(result);
        if (top?.corretorId) {
          setForm((current) =>
            current.corretorId === "a_definir"
              ? { ...current, corretorId: top.corretorId! }
              : current,
          );
        }
      } catch (err) {
        console.error("[duplicate-lookup]", err);
        if (!cancelled) setMatchError(true);
      }
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookupKey, open, isNew]);

  if (!open) return null;

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    if (key === "orcamentoMin" || key === "orcamentoMax")
      setValidation((current) => ({ ...current, orcamento: undefined }));
    if (validation[key as keyof AtendimentoCreateInput]) {
      setValidation((current) => ({ ...current, [key]: undefined }));
    }
  }

  async function changeContext(agency: ImobiliariaAtendimento, purpose: AtendimentoFinalidade) {
    if (agency === form.imobiliaria && purpose === form.finalidade) return true;
    if (contextInFlight.current || saving) return false;
    if (recordId && !saved.data) {
      setPropertyNotice(
        "Consulte os vínculos salvos antes de alterar a imobiliária ou a finalidade.",
      );
      return false;
    }

    const request = ++contextRequest.current;
    contextInFlight.current = true;
    setCheckingContext(true);
    setPropertyNotice("");
    try {
      if (selected.length) {
        const eligible = await checkAttendanceProperties({
          data: {
            attendanceId: recordId ?? null,
            agency,
            purpose,
            order: propertyChoices(selected),
          },
        });
        if (request !== contextRequest.current) return false;
        const checked = new Map(
          eligible.map((link) => [link.linkId ?? link.property.id, link.property]),
        );
        const incompatible = selected.filter((item) => !checked.has(selectedPropertyKey(item)));
        if (incompatible.length) {
          const names = incompatible.map(({ property }) =>
            property
              ? [propertyCodeLabel(property), property.title].filter(Boolean).join(" · ")
              : "Imóvel indisponível",
          );
          if (
            !window.confirm(
              `Estes vínculos estão indisponíveis ou são incompatíveis com a nova imobiliária ou finalidade:

${names.join("\n")}

Continuar e removê-los ao salvar?`,
            )
          )
            return false;
        }
        const compatible = selected.flatMap((item) => {
          const property = checked.get(selectedPropertyKey(item));
          return property ? [{ ...item, property }] : [];
        });
        if (incompatible.length) {
          const promoted =
            compatible[0]?.property &&
            selectedPropertyKey(compatible[0]) !== selectedPropertyKey(selected[0])
              ? ` ${compatible[0].property.title} assumiu como principal.`
              : "";
          setPropertyNotice(
            `${incompatible.length} vínculo(s) serão removidos ao salvar.${promoted}`,
          );
        }
        changeSelection(compatible);
      } else if (recordId) {
        changeSelection([]);
      }
      setForm((current) => ({ ...current, imobiliaria: agency, finalidade: purpose }));
      return true;
    } catch (err) {
      if (request === contextRequest.current) {
        setPropertyNotice(err instanceof Error ? err.message : "Falha ao conferir os vínculos.");
      }
      return false;
    } finally {
      if (request === contextRequest.current) {
        contextInFlight.current = false;
        setCheckingContext(false);
      }
    }
  }

  async function applyMatch(match: ContactMatch) {
    if (
      match.imobiliaria &&
      match.imobiliaria !== form.imobiliaria &&
      !(await changeContext(match.imobiliaria as ImobiliariaAtendimento, form.finalidade))
    )
      return;
    const clientMatch = matches.find((m) => m.source === "client");
    setForm((current) => ({
      ...current,
      clienteId: current.clienteId || clientMatch?.id || "",
      clienteNome: current.clienteNome.trim() ? current.clienteNome : match.clienteNome,
      telefone: current.telefone.trim() ? current.telefone : formatPhoneBR(match.telefone),
      email: current.email.trim() ? current.email : (match.email ?? ""),
      corretorId:
        match.corretorId && (current.corretorId === "a_definir" || isOpenMatch(match))
          ? match.corretorId
          : current.corretorId,
    }));
  }

  function openExisting(match: ContactMatch) {
    requestClose();
    if (match.source === "client") {
      void navigate({ to: "/clientes/$clienteId", params: { clienteId: match.id } });
    } else {
      void navigate({ to: "/atendimentos", search: { id: match.id } as never });
    }
  }

  function updateStatus(status: AtendimentoStatus) {
    setForm((current) => ({
      ...current,
      status,
      pipelineStage:
        status === "perdido"
          ? "perdido"
          : status === "arquivado"
            ? "arquivado"
            : status === "fechado"
              ? "fechamento"
              : current.pipelineStage === "perdido" || current.pipelineStage === "arquivado"
                ? statusToPipelineStage(status)
                : current.pipelineStage,
      proximoPasso:
        status === "visita_agendada" && !current.proximoPasso
          ? "agendar_visita"
          : current.proximoPasso,
    }));
    setValidation((current) => ({ ...current, status: undefined }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving || contextInFlight.current) return;
    const broker = brokerOptions.find((item) => item.id === form.corretorId);
    const editing = initialRef.current;
    const input: AtendimentoCreateInput = {
      clienteId: optional(form.clienteId),
      clienteNome: form.clienteNome,
      telefone: form.telefone,
      email: optional(form.email),
      contatoPreferencial: form.contatoPreferencial,
      origem: form.origem,
      fonteProspeccao: form.fonteProspeccao || undefined,
      imobiliaria: form.imobiliaria,
      corretorId: optional(form.corretorId),
      corretorNome: form.corretorId === "a_definir" ? undefined : broker?.nome,
      finalidade: form.finalidade,
      tipoImovel: form.tipoImovel,
      dormitorios: form.dormitorios,
      bairroInteresse: optional(form.bairroInteresse),
      orcamentoMin: parseCurrencyBR(form.orcamentoMin),
      orcamentoMax: parseCurrencyBR(form.orcamentoMax),
      ...(selection !== null && {
        imoveisVinculados: {
          expected: expectedLinks.current ?? [],
          order: propertyChoices(selection),
          version: editing?.atualizadoEm ?? null,
        },
      }),
      interesseDescricao: optional(form.interesseDescricao),
      prioridade: form.prioridade,
      status: form.status,
      pipelineStage: form.pipelineStage,
      proximoRetorno: buildProximoRetornoIso(form.proximoRetornoData, form.proximoRetornoHora),
      proximoPasso: form.proximoPasso || undefined,
      observacoes: optional(form.observacoes),
      historicoInicial: optional(form.historicoInicial),
      motivoPerda: form.status === "perdido" ? optional(form.motivoPerda) : undefined,
    };

    const result = validateAtendimentoInput(input);
    setValidation(result.errors);
    if (!result.ok) {
      requestAnimationFrame(() => {
        const invalid = formRef.current?.querySelector<HTMLElement>(
          "[data-invalid=true] :is(input,textarea,select)",
        );
        invalid?.focus({ preventScroll: true });
        invalid?.scrollIntoView({ block: "center", behavior: "instant" });
      });
      return;
    }

    if (isNew && owned) {
      const chosen = form.corretorId;
      if (chosen !== owned.corretorId) {
        if (!canReassign) {
          setDupNotice(
            `Este cliente já está em atendimento com ${owned.corretorNome ?? "outro corretor"}. Só a secretaria ou o administrador pode encaminhar para outro corretor.`,
          );
          return;
        }
        const ok = window.confirm(
          `${owned.clienteNome} já está em atendimento aberto com ${owned.corretorNome ?? "outro corretor"}. Deseja mesmo encaminhar este novo atendimento para outro corretor?`,
        );
        if (!ok) return;
      } else if (!acknowledged) {
        setDupNotice(
          "Já existe um atendimento aberto para este cliente. Prefira abrir o existente ou clique em “Cadastrar mesmo assim”.",
        );
        return;
      }
    }

    setSaving(true);
    try {
      await onSubmit(input);
      setForm(formFromAtendimento());
      setValidation({});
      onOpenChange(false);
    } catch {
      // erro tratado pelo caller (toast). Mantém o modal aberto e os dados.
    } finally {
      setSaving(false);
    }
  }

  const hasErrors = Object.values(validation).some(Boolean);
  const showDelete = Boolean(initialValue && canDelete && onDelete);

  async function handleDelete() {
    if (!onDelete || deleting) return;
    setDeleting(true);
    try {
      await onDelete();
      setConfirmDeleteOpen(false);
    } catch {
      // erro tratado pelo caller (toast); mantém o modal aberto.
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#0f3037]/40" />
        <Dialog.Content
          className="attendance-workspace att-form-shell"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            origin.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null;
            formRef.current
              ?.querySelector<HTMLInputElement>("input[autocomplete=name]")
              ?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            if (origin.current?.isConnected) {
              event.preventDefault();
              origin.current.focus({ preventScroll: true });
            }
          }}
        >
          <form ref={formRef} onSubmit={submit} className="att-form">
            <header className="border-b border-white/55 bg-white/58 px-5 py-3 sm:px-6 sm:py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <Dialog.Title className="font-display text-xl font-semibold tracking-tight">
                    {initialValue ? "Editar atendimento" : "Novo atendimento"}
                  </Dialog.Title>
                  <Dialog.Description className="mt-1 hidden max-w-2xl text-sm leading-5 text-muted-foreground sm:block">
                    {initialValue
                      ? "Atualize o interesse, a etapa e a próxima ação."
                      : "Informe o contato, o interesse e quem vai dar continuidade."}
                  </Dialog.Description>
                </div>
                <button
                  type="button"
                  aria-label="Fechar"
                  disabled={saving || deleting}
                  onClick={requestClose}
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-white/70 text-foreground/65 shadow-sm transition hover:text-foreground active:scale-95"
                >
                  <X className="size-4" />
                </button>
              </div>

              <nav className="att-form-nav" aria-label="Seções do atendimento">
                {sections.map((section, index) => (
                  <button
                    type="button"
                    key={section}
                    onClick={() => {
                      const block = formRef.current?.querySelector<HTMLElement>(
                        '[data-section="' + (index + 1) + '"]',
                      );
                      block?.focus({ preventScroll: true });
                      block?.scrollIntoView({ block: "start", behavior: "instant" });
                    }}
                  >
                    {index + 1}. {section}
                  </button>
                ))}
              </nav>
            </header>

            <div className="att-form-scroll">
              {hasErrors && (
                <div className="mb-4 rounded-2xl border border-destructive/20 bg-destructive/8 px-4 py-3 text-xs font-medium text-destructive">
                  Revise os campos destacados antes de salvar.
                  {validation.orcamento && (
                    <span className="mt-1 block">{validation.orcamento}</span>
                  )}
                </div>
              )}

              <div className="grid gap-4 lg:grid-cols-2">
                <FormSection
                  step="1"
                  title="Entrada do contato"
                  description="Quem entrou em contato, como prefere falar e de onde veio."
                >
                  <Field label="Nome do contato" error={validation.clienteNome}>
                    <input
                      value={form.clienteNome}
                      onChange={(event) => update("clienteNome", event.target.value)}
                      className={inputClass(validation.clienteNome)}
                      autoComplete="name"
                      required
                    />
                  </Field>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Telefone" error={validation.telefone}>
                      <input
                        value={form.telefone}
                        onChange={(event) => update("telefone", formatPhoneBR(event.target.value))}
                        className={inputClass(validation.telefone)}
                        inputMode="tel"
                        placeholder="(55) 99999-9999"
                        required
                      />
                    </Field>
                    <Field label="E-mail" error={validation.email}>
                      <input
                        value={form.email}
                        onChange={(event) => update("email", event.target.value)}
                        className={inputClass(validation.email)}
                        inputMode="email"
                        placeholder="Opcional"
                      />
                    </Field>
                  </div>

                  {isNew && matchError && (
                    <p className="rounded-xl bg-muted px-3 py-2 text-[11px] text-muted-foreground">
                      Não foi possível conferir duplicidade agora; você pode seguir e o sistema
                      confere ao salvar.
                    </p>
                  )}
                  {isNew && matches.length > 0 && (
                    <DuplicateBanner
                      matches={matches}
                      stale={isOnlyStaleHistory(matches)}
                      acknowledged={acknowledged}
                      notice={dupNotice}
                      onOpen={openExisting}
                      onApply={applyMatch}
                      onAcknowledge={() => {
                        setAcknowledged(true);
                        setDupNotice(null);
                      }}
                    />
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Contato preferencial">
                      <TypedSelect
                        value={form.contatoPreferencial}
                        onChange={(value) =>
                          update("contatoPreferencial", value as ContatoPreferencialAtendimento)
                        }
                        options={atendimentoContatoOptions}
                      />
                    </Field>
                    <Field label="Origem do lead" error={validation.origem}>
                      <TypedSelect
                        value={form.origem}
                        onChange={(value) => update("origem", value as OrigemLeadAtendimento)}
                        options={atendimentoOrigemOptions}
                      />
                    </Field>
                  </div>

                  <Field
                    label="Fonte de prospecção"
                    error={validation.fonteProspeccao}
                    hint={
                      atendimentoFonteProspeccaoOptions.find(
                        (option) => option.value === form.fonteProspeccao,
                      )?.description ?? "Indique como o contato chegou até a equipe."
                    }
                  >
                    <div className="grid gap-2 sm:grid-cols-2">
                      {atendimentoFonteProspeccaoOptions.map((option) => {
                        const active = form.fonteProspeccao === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={active}
                            aria-label={option.label}
                            onClick={() => update("fonteProspeccao", option.value)}
                            className={cn(
                              "rounded-2xl border px-3 py-3 text-left text-sm font-semibold transition",
                              active
                                ? "border-teal-700/45 bg-teal-700/10 text-teal-900 ring-4 ring-teal-700/10"
                                : "border-white/65 bg-white/72 text-foreground/70 hover:bg-white",
                            )}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  </Field>
                </FormSection>

                <FormSection
                  step="2"
                  title="Interesse comercial"
                  description="Tipo de imóvel, localização e faixa de preço."
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Tipo de atendimento" error={validation.finalidade}>
                      <TypedSelect
                        value={form.finalidade}
                        onChange={(value) =>
                          void changeContext(form.imobiliaria, value as AtendimentoFinalidade)
                        }
                        options={atendimentoFinalidadeOptions.filter(
                          (opt) => opt.value !== "ambos" || form.finalidade === "ambos",
                        )}
                      />
                    </Field>
                    <Field label="Tipo de imóvel" error={validation.tipoImovel}>
                      <TypedSelect
                        value={form.tipoImovel}
                        onChange={(value) => update("tipoImovel", value as TipoImovelInteresse)}
                        options={atendimentoTipoImovelOptions}
                      />
                    </Field>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Dormitórios">
                      <TypedSelect
                        value={form.dormitorios}
                        onChange={(value) => update("dormitorios", value as DormitoriosAtendimento)}
                        options={atendimentoDormitoriosOptions}
                      />
                    </Field>
                    <Field label="Região/Bairro">
                      <input
                        value={form.bairroInteresse}
                        onChange={(event) => update("bairroInteresse", event.target.value)}
                        className={inputClass()}
                        placeholder="Centro, Cruzeiro..."
                      />
                    </Field>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Orçamento mínimo" error={validation.orcamento}>
                      <input
                        value={form.orcamentoMin}
                        onChange={(event) =>
                          update("orcamentoMin", formatCurrencyBR(event.target.value))
                        }
                        className={inputClass(validation.orcamento)}
                        inputMode="numeric"
                        placeholder="R$ 0"
                      />
                    </Field>
                    <Field label="Orçamento máximo">
                      <input
                        value={form.orcamentoMax}
                        onChange={(event) =>
                          update("orcamentoMax", formatCurrencyBR(event.target.value))
                        }
                        className={inputClass(validation.orcamento)}
                        inputMode="numeric"
                        placeholder="R$ 0"
                      />
                    </Field>
                  </div>

                  <Field label="Descrição livre do interesse">
                    <textarea
                      value={form.interesseDescricao}
                      onChange={(event) => update("interesseDescricao", event.target.value)}
                      className={cn(inputClass(), "min-h-20 resize-none leading-5")}
                      placeholder="Características desejadas e contexto da busca. Este texto não será usado como imóvel vinculado."
                    />
                  </Field>
                </FormSection>
                <Suspense
                  fallback={
                    <p role="status" className="col-span-full text-sm">
                      Carregando o seletor de imóveis…
                    </p>
                  }
                >
                  <AttendancePropertyPicker
                    key={recordId ?? "new"}
                    agency={form.imobiliaria}
                    purpose={form.finalidade}
                    editing={!!recordId}
                    checking={checkingContext}
                    saved={saved}
                    selected={selected}
                    onSelect={changeSelection}
                  />
                </Suspense>
                {checkingContext && (
                  <p role="status" className="text-xs text-muted-foreground">
                    Conferindo os imóveis no novo recorte…
                  </p>
                )}
                {propertyNotice && (
                  <p role="alert" className="col-span-full text-sm text-destructive">
                    {propertyNotice}
                  </p>
                )}

                <FormSection
                  step="3"
                  title="Vínculo operacional"
                  description="Selecione a imobiliária, o responsável e a etapa."
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Imobiliária" error={validation.imobiliaria}>
                      <TypedSelect
                        value={form.imobiliaria}
                        onChange={(value) =>
                          void changeContext(value as ImobiliariaAtendimento, form.finalidade)
                        }
                        options={atendimentoImobiliariaOptions}
                      />
                    </Field>
                    <Field label="Corretor responsável">
                      <select
                        value={form.corretorId}
                        onChange={(event) => update("corretorId", event.target.value)}
                        className={inputClass()}
                      >
                        {sortedBrokerOptions.map((broker) => (
                          <option key={broker.id} value={broker.id}>
                            {broker.label}
                          </option>
                        ))}
                      </select>
                      {hiddenBrokersCount > 0 && (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {hiddenBrokersCount === 1
                            ? "1 corretor não atende esta imobiliária e ficou fora da lista."
                            : `${hiddenBrokersCount} corretores não atendem esta imobiliária e ficaram fora da lista.`}
                        </p>
                      )}
                      {isNew && owned && form.corretorId !== owned.corretorId && (
                        <p className="mt-1 text-[11px] font-medium text-amber-700">
                          {canReassign
                            ? `Atenção: este cliente já está com ${owned.corretorNome ?? "outro corretor"}. Será pedida confirmação ao salvar.`
                            : `Este cliente já está com ${owned.corretorNome ?? "outro corretor"}; você não pode assumi-lo por aqui.`}
                        </p>
                      )}
                      {form.corretorId !== "a_definir" &&
                        currentUser &&
                        form.corretorId !== currentUser.id && (
                          <p className="mt-1 text-[11px] text-primary/80">
                            O corretor será notificado automaticamente ao salvar.
                          </p>
                        )}
                    </Field>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Prioridade" error={validation.prioridade}>
                      <TypedSelect
                        value={form.prioridade}
                        onChange={(value) => update("prioridade", value as PrioridadeAtendimento)}
                        options={atendimentoPrioridadeOptions}
                      />
                    </Field>
                    <Field label="Etapa do funil">
                      <select
                        value={form.pipelineStage}
                        onChange={(event) => {
                          const stage = event.target.value as PipelineStage;
                          setForm((current) => ({
                            ...current,
                            pipelineStage: stage,
                            status:
                              stage === "perdido"
                                ? "perdido"
                                : stage === "arquivado"
                                  ? "arquivado"
                                  : current.status === "perdido" || current.status === "arquivado"
                                    ? "em_atendimento"
                                    : current.status,
                            motivoPerda: stage === "perdido" ? current.motivoPerda : "",
                          }));
                        }}
                        className={inputClass()}
                      >
                        {pipelineStageOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>

                  <Field label="Status detalhado" error={validation.status}>
                    <TypedSelect
                      value={form.status}
                      onChange={(value) => updateStatus(value as AtendimentoStatus)}
                      options={atendimentoStatusOptions}
                    />
                  </Field>
                  {requestsAttendanceVisit(form, initialValue) && (
                    <p className="text-xs text-muted-foreground">
                      Após salvar os dados, confirme o compromisso para mover o atendimento para
                      Visita.
                    </p>
                  )}

                  {form.status === "perdido" && (
                    <Field label="Motivo da perda" error={validation.motivoPerda}>
                      <input
                        value={form.motivoPerda}
                        onChange={(event) => update("motivoPerda", event.target.value)}
                        className={inputClass(validation.motivoPerda)}
                        placeholder="Preço, localização, crédito, desistência..."
                      />
                    </Field>
                  )}
                </FormSection>

                <FormSection
                  step="4"
                  title="Próximo passo"
                  description="Escolha a data e a ação para o próximo contato."
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Data do próximo retorno">
                      <input
                        type="date"
                        value={form.proximoRetornoData}
                        onChange={(event) => update("proximoRetornoData", event.target.value)}
                        className={cn(inputClass(), "w-full min-w-0")}
                        aria-label="Data do próximo retorno"
                      />
                    </Field>
                    <Field label="Horário (opcional)">
                      <input
                        type="time"
                        value={form.proximoRetornoHora}
                        onChange={(event) => update("proximoRetornoHora", event.target.value)}
                        className={cn(inputClass(), "w-full min-w-0")}
                        aria-label="Horário do próximo retorno (opcional)"
                        placeholder="09:00"
                      />
                    </Field>
                  </div>
                  <p className="-mt-1 text-[13px] leading-5 text-muted-foreground">
                    Se deixar o horário em branco, o retorno fica para as 9h.
                  </p>

                  <Field label="Tipo de próximo passo">
                    <select
                      value={form.proximoPasso}
                      onChange={(event) =>
                        update("proximoPasso", event.target.value as FormState["proximoPasso"])
                      }
                      className={cn(inputClass(), "w-full min-w-0")}
                    >
                      <option value="">A definir</option>
                      {atendimentoProximoPassoOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <p className="-mt-1 text-[13px] leading-5 text-muted-foreground">
                    Ao escolher uma data, você cria um compromisso na Agenda. A sincronização com o
                    Google depende da conexão do responsável.
                  </p>

                  <Field label="Observações internas">
                    <textarea
                      value={form.observacoes}
                      onChange={(event) => update("observacoes", event.target.value)}
                      className={cn(inputClass(), "min-h-20 resize-none leading-5")}
                      placeholder="Informações úteis para a equipe comercial."
                    />
                  </Field>

                  <Field label="Histórico inicial">
                    <textarea
                      value={form.historicoInicial}
                      onChange={(event) => update("historicoInicial", event.target.value)}
                      className={cn(inputClass(), "min-h-20 resize-none leading-5")}
                      placeholder="Resumo do primeiro contato. O sistema também registrará a criação automaticamente."
                    />
                  </Field>
                </FormSection>
              </div>
            </div>

            <footer className="flex items-center justify-between gap-3 border-t border-white/60 bg-white/62 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={requestClose}
                  disabled={deleting || saving}
                  className="rounded-2xl bg-white/75 px-4 py-3 text-sm font-semibold text-foreground/70 shadow-sm transition hover:text-foreground active:scale-[0.98] disabled:opacity-60"
                >
                  Cancelar
                </button>
                {showDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    disabled={deleting || saving}
                    className="flex items-center gap-2 rounded-2xl px-3 py-3 text-sm font-semibold text-destructive transition hover:bg-destructive/10 active:scale-[0.98] disabled:opacity-60"
                  >
                    <Trash2 className="size-4" />
                    <span className="hidden sm:inline">Excluir atendimento</span>
                    <span className="sm:hidden">Excluir</span>
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={saving || deleting || checkingContext}
                className="flex items-center gap-2 rounded-2xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-teal-900/20 transition hover:bg-teal-800 active:scale-[0.98] disabled:opacity-70"
              >
                {saving ? "Salvando..." : initialValue ? "Salvar alterações" : "Salvar atendimento"}
                {!saving && <ChevronRight className="size-4" />}
              </button>
            </footer>
          </form>

          {showDelete && (
            <AlertDialog
              open={confirmDeleteOpen}
              onOpenChange={(next) => {
                if (deleting) return;
                setConfirmDeleteOpen(next);
              }}
            >
              <AlertDialogContent className="w-[calc(100%_-_2rem)] max-w-md rounded-2xl border-border bg-background p-5 shadow-2xl sm:p-6">
                <AlertDialogHeader>
                  <AlertDialogTitle>Excluir atendimento?</AlertDialogTitle>
                  <AlertDialogDescription>
                    O atendimento de{" "}
                    <strong className="text-foreground">{initialValue?.clienteNome}</strong> será
                    removido definitivamente, junto com o histórico, os vínculos de corretor e os
                    registros de notificação. Esta ação não pode ser desfeita.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={deleting}>Manter atendimento</AlertDialogCancel>
                  <AlertDialogAction
                    disabled={deleting}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={(event) => {
                      event.preventDefault();
                      void handleDelete();
                    }}
                  >
                    {deleting ? "Excluindo..." : "Excluir definitivamente"}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function FormSection({
  step,
  title,
  description,
  children,
}: {
  step: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="att-form-section" tabIndex={-1} data-section={step}>
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-sm font-semibold text-primary">
          {step}
        </span>
        <div>
          <h3 className="text-base font-semibold tracking-tight">{title}</h3>
          <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="att-field" data-invalid={Boolean(error)}>
      <span>
        {label}
        {error && (
          <span role="alert" className="block text-destructive">
            {error}
          </span>
        )}
      </span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-[13px] text-muted-foreground">{hint}</span>}
    </label>
  );
}

function TypedSelect<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: string) => void;
  options: readonly { value: T; label: string }[];
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={inputClass()}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function inputClass(error?: string) {
  return cn(
    "min-h-11 w-full rounded-lg border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground",
    error ? "border-destructive" : "border-input",
  );
}

function formFromAtendimento(value?: Atendimento | null): FormState {
  if (!value) return { ...initialForm };
  return {
    clienteId: value.clienteId ?? "",
    clienteNome: value.clienteNome,
    telefone: formatPhoneBR(value.telefone),
    email: value.email ?? "",
    contatoPreferencial: value.contatoPreferencial,
    origem: value.origem,
    fonteProspeccao: value.fonteProspeccao ?? "",
    imobiliaria: value.imobiliaria,
    corretorId: value.corretorId ?? "a_definir",
    prioridade: value.prioridade,
    status: value.status,
    pipelineStage: value.pipelineStage,
    finalidade: value.finalidade,
    tipoImovel: value.tipoImovel,
    dormitorios: value.dormitorios ?? "nao_aplica",
    bairroInteresse: value.bairroInteresse ?? "",
    orcamentoMin: formatCurrencyBR(value.orcamentoMin),
    orcamentoMax: formatCurrencyBR(value.orcamentoMax),
    interesseDescricao: value.interesseDescricao ?? "",
    proximoRetornoData: toDateInput(value.proximoRetorno),
    proximoRetornoHora: toTimeInput(value.proximoRetorno),
    proximoPasso: value.proximoPasso ?? "",
    observacoes: value.observacoes ?? "",
    historicoInicial: value.historicoInicial ?? "",
    motivoPerda: value.motivoPerda ?? "",
  };
}

function toDateInput(iso?: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function toTimeInput(iso?: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(
    2,
    "0",
  )}`;
}

function optional(value: string) {
  const trimmed = value.trim();
  return trimmed || undefined;
}

function DuplicateBanner({
  matches,
  stale,
  acknowledged,
  notice,
  onOpen,
  onApply,
  onAcknowledge,
}: {
  matches: ContactMatch[];
  stale: boolean;
  acknowledged: boolean;
  notice: string | null;
  onOpen: (m: ContactMatch) => void;
  onApply: (m: ContactMatch) => void;
  onAcknowledge: () => void;
}) {
  const top = matches.slice(0, 3);
  const extra = matches.length - top.length;
  const hasOpen = matches.some(isOpenMatch);
  return (
    <div
      role="alert"
      className={cn(
        "rounded-2xl border px-4 py-3 text-xs",
        hasOpen
          ? "border-amber-300 bg-amber-50 text-amber-950"
          : "border-border bg-muted/60 text-foreground",
      )}
    >
      <div className="flex items-center gap-2 font-semibold">
        <UserCheck className="size-4" />
        {hasOpen
          ? "Cliente já cadastrado — atendimento em aberto"
          : stale
            ? "Cliente com histórico antigo"
            : "Cliente já cadastrado"}
      </div>
      <ul className="mt-2 space-y-2">
        {top.map((m) => (
          <li key={`${m.source}-${m.id}`} className="rounded-xl bg-background/70 px-3 py-2">
            <div className="font-semibold">{m.clienteNome}</div>
            <div className="mt-0.5 text-[11px] opacity-80">
              {formatPhoneBR(m.telefone)}
              {m.email ? ` · ${m.email}` : ""}
            </div>
            {m.source === "attendance" ? (
              <div className="mt-1 grid gap-0.5 text-[11px]">
                <span>
                  Corretor responsável:{" "}
                  <strong>{m.corretorNome ?? "Sem corretor atribuído"}</strong>
                </span>
                <span>
                  {m.pipelineStage ? pipelineStageLabel(m.pipelineStage as PipelineStage) : ""}
                  {m.status ? ` · ${atendimentoStatusLabel(m.status as AtendimentoStatus)}` : ""}
                  {m.imobiliaria
                    ? ` · ${atendimentoImobiliariaLabel(m.imobiliaria as ImobiliariaAtendimento)}`
                    : ""}
                </span>
                <span className="opacity-75">
                  Atendimento de {new Date(m.createdAt).toLocaleDateString("pt-BR")} · último
                  contato {new Date(m.updatedAt).toLocaleDateString("pt-BR")}
                </span>
              </div>
            ) : (
              <div className="mt-1 text-[11px] opacity-75">Cadastro na base de clientes</div>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpen(m)}
                className="rounded-full bg-teal-700 px-3 py-1 text-[11px] font-semibold text-white"
              >
                {m.source === "client" ? "Abrir cliente" : "Abrir atendimento existente"}
              </button>
              <button
                type="button"
                onClick={() => onApply(m)}
                className="rounded-full border border-current/20 bg-background px-3 py-1 text-[11px] font-semibold"
              >
                Usar estes dados
              </button>
            </div>
          </li>
        ))}
      </ul>
      {extra > 0 && (
        <p className="mt-1 text-[11px] opacity-75">+{extra} registro(s) com o mesmo contato.</p>
      )}
      {notice && <p className="mt-2 font-semibold text-destructive">{notice}</p>}
      {hasOpen && (
        <label className="mt-2 flex items-center gap-2 text-[11px] font-medium">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => e.target.checked && onAcknowledge()}
          />
          Cadastrar mesmo assim (criar um novo atendimento)
        </label>
      )}
    </div>
  );
}
