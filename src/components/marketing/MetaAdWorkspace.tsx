import { useStudioFocus } from "./useStudioFocus";
import {
  Building2,
  CalendarDays,
  ClipboardCheck,
  Globe2,
  ImageIcon,
  Instagram,
  Layers3,
  MapPin,
  MessageCircle,
  Target,
  Wallet,
} from "lucide-react";
import {
  StudioCard,
  StudioChoice,
  StudioReviewCard,
  StudioSteps,
  studioField,
} from "./CampaignStudio";
import { MetaTargetingFields, type MetaAssetScope } from "./MetaTargetingFields";
import { MetaPublicationPicker } from "./MetaPublicationPicker";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, Save, Send, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { useSession } from "@/lib/auth-mock";
import { useMarketingActions } from "@/hooks/useMarketingActions";
import { importDiscoveredMetaCampaign, type AdConnectionPublic } from "@/lib/ads/ads.functions";
import { metaWriteScopeMissing } from "@/lib/ads/capabilities";
import {
  listMetaAdDrafts,
  saveMetaAdDraft,
  getMetaAdDraft,
  submitMetaAdDraft,
  reconcileMetaAdCommand,
  resumeMetaAdCommand,
  listMetaAdCreationAssets,
  uploadMetaAdImage,
  refreshMetaAdDraft,
  changeMetaAdDelivery,
  changeMetaAdBudget,
} from "@/lib/ads/drafts.functions";
import {
  availableMetaPlacements,
  metaDestinations,
  metaPlacementLabels,
  type MetaAdDraft,
  type MetaAdDraftInput,
} from "@/lib/ads/drafts.model";
import {
  metaIssues,
  resetMetaIdentity,
  usableZone,
  metaStep,
  placementsFor,
} from "@/lib/marketing/studio-model";
import { isAdminUser } from "@/lib/access-control";
import { validateMetaImage } from "@/lib/ads/drafts.media";
import type { MetaPublication } from "@/lib/ads/publishing-assets.server";
import { AssetGallery, DraftButton, PreviewSwitch, StudioIssues } from "./StudioPreview";
import { MetaStudioPreview } from "./MetaStudioPreview";
import { MetaConnectionNotice, MetaIdentity } from "./MetaConnection";
import { accountDateTime, accountDateTimeInput, brlAmountMinor } from "@/lib/marketing/draft-input";

const steps = [
  { label: "Conta e identidade", icon: Building2 },
  { label: "Público e destino", icon: Target },
  { label: "Orçamento e calendário", icon: CalendarDays },
  { label: "Criativo e conteúdo", icon: ImageIcon },
  { label: "Revisão e envio", icon: ClipboardCheck },
];
const statusLabels: Record<string, string> = {
  rascunho: "Rascunho",
  enviando: "Enviando",
  pausado_na_meta: "Criado pausado na Meta",
  ativo: "Ativo",
  parcial: "Criação parcial",
  incerto: "Resultado incerto",
  falhou: "Falha",
};
const fieldClass = studioField + " mt-1.5 text-sm font-normal";
function connectionLabel(connection: AdConnectionPublic) {
  const agency = connection.imobiliaria === "morar" ? "Morar" : "Cordial";
  const label = connection.accountLabel?.trim() || connection.accountId;
  if (!label) return agency;
  return label.toLowerCase().split(/\W+/).includes(agency.toLowerCase())
    ? label
    : `${agency} · ${label}`;
}

export function MetaAdWorkspace({
  agency,
  connections,
  open,
  onOpenChange,
  onRestoreFocus,
  newDraftKey,
  range,
}: {
  newDraftKey: number;
  range: { since: string; until: string };
  agency: "cordial" | "morar" | "todas";
  connections: AdConnectionPublic[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRestoreFocus?: () => void;
}) {
  const actions = useMarketingActions();
  const session = useSession(),
    qc = useQueryClient();
  const list = useServerFn(listMetaAdDrafts),
    save = useServerFn(saveMetaAdDraft),
    get = useServerFn(getMetaAdDraft),
    submit = useServerFn(submitMetaAdDraft),
    reconcile = useServerFn(reconcileMetaAdCommand),
    resumeCommand = useServerFn(resumeMetaAdCommand),
    getAssets = useServerFn(listMetaAdCreationAssets),
    upload = useServerFn(uploadMetaAdImage);
  const [draft, setDraft] = useState<MetaAdDraft | null>(null);
  const [payload, setPayload] = useState<MetaAdDraftInput>({
    country: "BR",
    destination: "website",
    budget: { kind: "daily", currency: "BRL" },
    creative: { callToAction: "LEARN_MORE" },
  });
  const [chosenConnectionId, setConnectionId] = useState<string | null>(null);
  const [step, setStep] = useState(0),
    [dirty, setDirty] = useState(false),
    [approved, setApproved] = useState<{ payload: MetaAdDraftInput; connection: string }>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [budgetText, setBudgetText] = useState("");
  const [dateDrafts, setDateDrafts] = useState<{ startTime?: string; endTime?: string }>({});
  const [working, setWorking] = useState(false);
  const [preview, setPreview] = useState(false);
  const [post, setPost] = useState<MetaPublication>();
  const [saveFailed, setSaveFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState<string>();
  const [discard, setDiscard] = useState(false);
  const busy = useRef(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const draftTriggerRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    draftTriggerRef.current = null;
    setPreview(false);
    setPost(undefined);
    setSaveFailed(false);
    setDiscard(false);
    setDraft(null);
    setConnectionId(null);
    setPayload({
      country: "BR",
      destination: "website",
      budget: { kind: "daily", currency: "BRL" },
      creative: { callToAction: "LEARN_MORE" },
    });
    setBudgetText("");
    setDateDrafts({});
    setStep(0);
    setDirty(false);
    setApproved(undefined);
    setErrors({});
  }, [newDraftKey]);
  const choices = connections.filter(
    (c) =>
      c.platform === "meta" &&
      c.id &&
      c.imobiliaria &&
      (agency === "todas" || c.imobiliaria === agency) &&
      actions.can("create_draft", c.imobiliaria) &&
      actions.can("read_ad_budget", c.imobiliaria),
  );
  const configured = choices.filter((c) => c.accountId && c.pageId);
  const defaultConnectionId = configured.length === 1 ? (configured[0].id ?? "") : "";
  const connectionId = chosenConnectionId ?? defaultConnectionId;
  const selectedConnection = choices.find((c) => c.id === connectionId);
  const confirmed = approved?.payload === payload && approved.connection === connectionId;
  const missingWriteScope = metaWriteScopeMissing(selectedConnection?.capabilities);
  const scopedAgency = draft?.imobiliaria ?? selectedConnection?.imobiliaria;
  const assetScope: MetaAssetScope | undefined =
    connectionId && (scopedAgency === "cordial" || scopedAgency === "morar")
      ? { connectionId, imobiliaria: scopedAgency }
      : undefined;
  const drafts = useQuery({
    queryKey: ["marketing", "ad-drafts", session?.id, session?.perfil, agency],
    queryFn: () => list({ data: { imobiliaria: agency === "todas" ? undefined : agency } }),
    enabled: actions.can("create_draft", agency) && actions.can("read_ad_budget", agency),
    staleTime: 15_000,
  });
  const assets = useQuery({
    queryKey: ["marketing", "ad-assets", session?.id, session?.perfil, scopedAgency, connectionId],
    queryFn: ({ signal }) =>
      getAssets({
        signal,
        data: { connectionId, imobiliaria: scopedAgency as "cordial" | "morar" },
      }),
    enabled:
      open &&
      Boolean(selectedConnection?.accountId && selectedConnection.pageId && scopedAgency) &&
      actions.can("create_draft", scopedAgency) &&
      actions.can("read_ad_budget", scopedAgency),
    staleTime: 60_000,
    retry: false,
  });
  const live = useQuery({
    queryKey: ["marketing", "ad-draft", session?.id, session?.perfil, draft?.id],
    queryFn: () => get({ data: { id: draft!.id } }),
    enabled: open && Boolean(draft?.id) && actions.can("read_ad_budget", scopedAgency),
    refetchInterval: (query) => (query.state.data?.status === "enviando" ? 3000 : false),
  });
  const currentDraft =
    live.data &&
    draft &&
    live.data.id === draft.id &&
    live.data.revision >= draft.revision &&
    (draft.status === "rascunho" ||
      live.data.status !== "rascunho" ||
      live.data.revision > draft.revision)
      ? live.data
      : draft;
  useEffect(() => {
    if (
      live.data &&
      !dirty &&
      live.data.id === draft?.id &&
      live.data.revision >= (draft?.revision ?? 0) &&
      live.data.status !== "rascunho"
    )
      setPayload(live.data.payload);
  }, [live.data, dirty, draft?.id, draft?.revision]);
  const uncertain = Boolean(
    unconfirmed && unconfirmed === draft?.id && currentDraft?.status === "rascunho",
  );
  const changedRevision = !!draft && !!live.data && live.data.revision > draft.revision;
  const locked =
    uncertain ||
    (currentDraft &&
      (!["rascunho", "falhou"].includes(currentDraft.status) ||
        currentDraft.commands?.some(
          (command) =>
            command.kind === "create_paused" &&
            Object.values(command.steps).some(
              (result) =>
                result?.id || ["done", "sending", "uncertain"].includes(result?.state ?? ""),
            ),
        )));
  const identityChanged = Boolean(
    draft &&
    selectedConnection &&
    (draft.account_id !== selectedConnection.accountId?.replace(/^act_/, "") ||
      draft.imobiliaria !== selectedConnection.imobiliaria ||
      draft.page_id !== selectedConnection.pageId),
  );
  const canSave = Boolean(
    !actions.isError &&
    selectedConnection?.accountId &&
    selectedConnection.pageId &&
    scopedAgency &&
    !identityChanged &&
    !changedRevision,
  );
  const library =
    assets.isError || identityChanged || !selectedConnection ? undefined : assets.data;
  const verifiedZone = usableZone(library?.timezone);
  const timeZone = verifiedZone ? library!.timezone : "America/Sao_Paulo";
  const activePayload = {
    ...payload,
    pageId: payload.pageId ?? selectedConnection?.pageId ?? undefined,
  };
  const issues = metaIssues(activePayload, Date.now());
  const pending: string[] = [];
  if (!selectedConnection)
    pending.push(
      choices.length
        ? "Selecione uma conexão para salvar."
        : "Nenhuma conexão autorizada para rascunhos.",
    );
  else if (!canSave)
    pending.push(
      changedRevision
        ? "Outra revisão já foi salva. Reabra o rascunho para conferir."
        : identityChanged
          ? "A conta ou Página deste rascunho mudou. Confira a conexão original."
          : "Confira a permissão, a conta e a Página para salvar.",
    );
  if (selectedConnection) {
    if (
      selectedConnection.status !== "connected" ||
      selectedConnection.capabilities?.token_valid === false
    )
      pending.push("A conexão precisa ser autorizada novamente.");
    if (assets.isError)
      pending.push("Não foi possível consultar a conta ou a Página. Confira o acesso aos ativos.");
    if (missingWriteScope)
      pending.push(
        "A conexão não tem a permissão ads_management. Habilite-a e execute o diagnóstico em Integrações.",
      );
    if (!actions.can("send_paused", scopedAgency))
      pending.push(
        "O seu perfil permite preparar o rascunho. O envio exige autorização operacional.",
      );
  }
  if (library) {
    if (!verifiedZone) pending.push("O fuso da conta ainda não foi confirmado.");
    if (library.currency !== "BRL") pending.push("A criação requer uma conta em reais.");
    if (
      activePayload.pageId !== library.page.id ||
      library.accountId !== selectedConnection?.accountId?.replace(/^act_/, "")
    )
      pending.push("Os ativos disponíveis não correspondem à identidade escolhida.");
    const assetIssue = (path: string, message: string) =>
      issues.push({ path, step: metaStep(path), message });
    if (!library.instagram && placementsFor(payload).some((v) => v.startsWith("instagram_")))
      assetIssue(
        "destination",
        "Escolha um destino compatível com os posicionamentos disponíveis.",
      );
    if (payload.destination === "whatsapp" && !library.whatsappAvailable)
      assetIssue("destination", "Escolha um destino disponível ou vincule o WhatsApp.");
    if (
      payload.destination === "lead_form" &&
      payload.formId &&
      !library.forms.some((f) => f.id === payload.formId)
    )
      assetIssue("formId", "Troque o formulário indisponível.");
  }
  const canSend = Boolean(
    canSave && !locked && library && !pending.length && !assets.isFetching && !live.isError,
  );
  const dirtyBudget = Boolean(budgetText && !brlAmountMinor(budgetText));
  const needsCheck =
    dirtyBudget ||
    Boolean(dateDrafts.startTime && !accountDateTime(dateDrafts.startTime, timeZone)) ||
    Boolean(dateDrafts.endTime && !accountDateTime(dateDrafts.endTime, timeZone));
  const frameRef = useRef<HTMLDivElement>(null);
  const focusStep = useStudioFocus(frameRef, working);
  function selectStep(next: number, path?: string) {
    setStep(next);
    setPreview(false);
    focusStep(path);
  }
  function showIssue(path: string, message: string) {
    setErrors({ [path]: message });
    selectStep(metaStep(path), path);
  }
  function updatePreview(next: boolean) {
    setPreview(next);
    requestAnimationFrame(() => {
      const root = editorRef.current?.querySelector(".studio-frame");
      if (root) root.scrollTop = 0;
    });
  }
  function update(patch: Partial<MetaAdDraftInput>) {
    if (chosenConnectionId === null && connectionId) setConnectionId(connectionId);
    setPayload((old) => ({ ...old, ...patch }));
    setSaveFailed(false);
    setDirty(true);
    setApproved(undefined);
    setErrors({});
  }
  function refresh() {
    void qc.invalidateQueries({ queryKey: ["marketing", "ad-drafts"] });
    void qc.invalidateQueries({ queryKey: ["marketing", "ad-draft"] });
  }
  function changeDate(key: "startTime" | "endTime", raw: string) {
    setDateDrafts((old) => ({ ...old, [key]: raw }));
    update({
      budget: { ...payload.budget, [key]: raw ? accountDateTime(raw, timeZone) : undefined },
    });
  }
  async function persist() {
    const invalid = Object.entries(dateDrafts).find(
      ([, raw]) => raw && !accountDateTime(raw, timeZone),
    );
    if (invalid) {
      showIssue(`budget.${invalid[0]}`, "Informe uma data e hora válidas no fuso da conta.");
      return null;
    }

    if (dirtyBudget) {
      showIssue("budget.amountMinor", "Informe um valor positivo com até duas casas decimais.");
      return null;
    }
    if (!canSave || !connectionId || !scopedAgency || locked) {
      setSaveFailed(true);
      selectStep(0, "connectionId");
      return null;
    }
    if (!dirty) return draft;
    setSaveFailed(false);
    const saved = await save({
      data: {
        ...(draft ? { id: draft.id, expectedRevision: draft.revision } : {}),
        connectionId,
        imobiliaria: scopedAgency as "cordial" | "morar",
        payload: activePayload,
      },
    });
    setDraft(saved);
    setConnectionId(saved.connection_id);
    setDateDrafts({});
    setPayload(saved.payload);
    setDirty(false);
    refresh();
    return saved;
  }
  async function saveAnd(next?: number) {
    if (busy.current || imageUpload.isPending) return;
    if (next !== undefined && (!dirty || !canSave || locked)) {
      selectStep(next);
      return;
    }
    busy.current = true;
    setWorking(true);
    try {
      const saved = await persist();
      if (saved && next !== undefined) selectStep(next);
    } catch {
      setSaveFailed(true);
      toast.error("O rascunho não foi salvo. Confira a conexão e tente novamente.");
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }
  async function sendPaused() {
    if (!confirmed || busy.current || !canSend || imageUpload.isPending) return;
    const issue = metaIssues(activePayload, Date.now())[0] ?? issues[0];
    if (issue) {
      showIssue(issue.path, issue.message);
      return;
    }
    busy.current = true;
    setWorking(true);
    setSending(true);
    setApproved(undefined);
    let sent: string | undefined;
    try {
      const saved = dirty || !draft ? await persist() : draft;
      if (!saved) return;
      sent = saved.id;
      const result = await submit({
        data: { id: saved.id, expectedRevision: saved.revision, confirmation: "CREATE_PAUSED" },
      });
      setDraft({
        ...saved,
        status:
          result.state === "done"
            ? "pausado_na_meta"
            : result.state === "uncertain"
              ? "incerto"
              : result.state === "partial"
                ? "parcial"
                : result.state === "failed"
                  ? "falhou"
                  : "enviando",
      });
      refresh();
      toast(
        result.state === "done"
          ? "Hierarquia criada pausada e conferida na Meta. A aprovação e a entrega são etapas separadas."
          : "Comando registrado. Confira o estado e os IDs antes de tentar novamente.",
      );
    } catch {
      if (sent) {
        setUnconfirmed(sent);
        toast.error(
          "Envio não confirmado. Consulte o comando persistido antes de tentar novamente.",
        );
      } else {
        setSaveFailed(true);
        toast.error("Não foi possível salvar esta revisão. O envio não foi iniciado.");
      }
      refresh();
    } finally {
      busy.current = false;
      setWorking(false);
      setSending(false);
    }
  }
  const resume = useMutation({
    mutationFn: (id: string) => resumeCommand({ data: { id } }),
    onSuccess: (result) => {
      refresh();
      toast(
        result.state === "done"
          ? "Comando concluído e conferido na Meta."
          : "Retomada registrada. Confira o resultado antes de repetir.",
      );
    },
    onError: () => {
      refresh();
      toast.error("A retomada não foi confirmada. Confira o estado persistido.");
    },
  });
  const recovery = useMutation({
    mutationFn: (id: string) => reconcile({ data: { id } }),
    onSuccess: refresh,
    onError: () =>
      toast.error(
        "Ainda não foi possível reconciliar. Não repita a criação enquanto o resultado for incerto.",
      ),
  });
  const imageUpload = useMutation({
    mutationFn: async (file: File) => {
      if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 5 * 1024 * 1024)
        throw new Error("Formato inválido");
      validateMetaImage(new Uint8Array(await file.arrayBuffer()));
      const decoded = await createImageBitmap(file);
      decoded.close();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      return upload({
        data: {
          connectionId,
          imobiliaria: scopedAgency as "cordial" | "morar",
          base64,
          fileName: file.name,
        },
      });
    },
    onSuccess: (image) => {
      update({ creative: { ...payload.creative, imageHash: image.hash } });
      void assets.refetch();
    },
  });
  function openDraft(item: MetaAdDraft, trigger: HTMLElement) {
    draftTriggerRef.current = trigger;
    setDateDrafts({});
    setDraft(item);
    setPayload(item.payload);
    setConnectionId(item.connection_id);
    setBudgetText(
      item.payload.budget?.amountMinor
        ? (Number(item.payload.budget.amountMinor) / 100).toFixed(2).replace(".", ",")
        : "",
    );
    setStep(item.status === "rascunho" ? (metaIssues(item.payload, Date.now())[0]?.step ?? 4) : 4);
    setPreview(false);
    setPost(undefined);
    setSaveFailed(false);
    setDiscard(false);
    imageUpload.reset();
    setDirty(false);
    setApproved(undefined);
    setErrors({});
    onOpenChange(true);
  }
  const permittedDrafts = drafts.data?.filter(
    (item) =>
      actions.can("read_ad_budget", item.imobiliaria) &&
      actions.can("create_draft", item.imobiliaria),
  );
  const selectedImage = library?.images.find((image) => image.hash === payload.creative?.imageHash);
  const canUpload = canSend && !working && !imageUpload.isPending;
  const submitting = working || imageUpload.isPending;
  const notice = sending
    ? "Aguardando confirmação da Meta…"
    : working
      ? "Salvando…"
      : saveFailed
        ? "Falha ao salvar · edição local"
        : dirty
          ? "Alterações locais"
          : draft
            ? `Revisão ${draft.revision} · ${currentDraft?.status === "rascunho" ? "Salvo no servidor" : statusLabels[currentDraft?.status ?? draft.status]}`
            : "Novo rascunho · ainda não salvo";
  const review = issues.filter((i) => i.path !== "pageId" || !pending.length);
  return (
    <>
      {drafts.isError ? (
        <p className="text-sm text-red-800">
          Não foi possível carregar os rascunhos.{" "}
          <button className="min-h-11 underline" onClick={() => void drafts.refetch()}>
            Tentar novamente
          </button>
        </p>
      ) : (
        Boolean(permittedDrafts?.length) && (
          <section className="studio-drafts">
            <h2>
              {permittedDrafts?.some((item) => item.status === "rascunho")
                ? "Continuar edição"
                : "Envios à Meta"}
            </h2>
            <ul>
              {permittedDrafts?.map((item) => (
                <li key={item.id}>
                  <DraftButton
                    name={item.payload.name}
                    date={item.updated_at}
                    status={statusLabels[item.status] ?? item.status}
                    agency={item.imobiliaria === "morar" ? "Morar" : "Cordial"}
                    step={
                      item.status === "rascunho"
                        ? steps[metaIssues(item.payload, Date.now())[0]?.step ?? 4].label
                        : undefined
                    }
                    onOpen={(el) => openDraft(item, el)}
                  />
                </li>
              ))}
            </ul>
          </section>
        )
      )}
      <Sheet
        open={open && (!scopedAgency || actions.can("read_ad_budget", scopedAgency))}
        onOpenChange={(next) => {
          if (!next && (submitting || busy.current)) return;
          if (!next && dirty && (!canSave || saveFailed || needsCheck || locked)) {
            setDiscard(true);
            setPreview(false);
            editorRef.current?.querySelector(".studio-frame")?.scrollTo({ top: 0 });
            return;
          }
          if (!next && dirty) {
            busy.current = true;
            void (async () => {
              try {
                setWorking(true);
                const saved = await persist();
                if (saved) onOpenChange(false);
              } catch {
                setSaveFailed(true);
                toast.error(
                  "Não foi possível salvar. O rascunho continua aberto para preservar suas alterações.",
                );
              } finally {
                busy.current = false;
                setWorking(false);
              }
            })();
            return;
          }
          onOpenChange(next);
        }}
      >
        <SheetContent
          side="right"
          data-provider="meta"
          className="campaign-studio op-studio op-surface flex h-full w-full max-w-full flex-col overflow-hidden p-0 sm:max-w-[min(1160px,97vw)]"
          data-preview={preview}
          closeLabel="Fechar assistente"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const target = draftTriggerRef.current;
            if (target?.isConnected && target.getClientRects().length > 0)
              target.focus({ preventScroll: true });
            else onRestoreFocus?.();
          }}
        >
          <div ref={editorRef} className="studio-viewport flex min-h-0 flex-1 flex-col">
            <SheetHeader className="studio-header text-left">
              <SheetTitle className="font-display text-2xl">
                {agency === "morar" ? "Criar campanha na Meta" : "Criar anúncio na Meta"}
              </SheetTitle>
              <SheetDescription role="status" data-failed={saveFailed}>
                {notice}
              </SheetDescription>
              <PreviewSwitch preview={preview} onChange={updatePreview} />
            </SheetHeader>
            <StudioSteps
              steps={steps}
              active={step}
              onSelect={(next) => {
                if (!submitting) selectStep(next);
              }}
            />
            <div className="studio-frame" ref={frameRef}>
              <div className="studio-body" tabIndex={-1}>
                {discard && (
                  <section role="alert" className="studio-issues">
                    <h3>Sair sem salvar as alterações locais?</h3>
                    <div className="studio-inline-actions">
                      <Button onClick={() => setDiscard(false)}>Continuar editando</Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setDirty(false);
                          setDiscard(false);
                          onOpenChange(false);
                        }}
                      >
                        Descartar alterações
                      </Button>
                    </div>
                  </section>
                )}
                {uncertain && (
                  <p className="studio-issues" role="alert">
                    Envio sem confirmação. Não repita a criação.{" "}
                    <button onClick={() => void live.refetch()}>Conferir resultado</button>
                  </p>
                )}
                {live.isError && (
                  <p role="alert" className="studio-issues">
                    Não foi possível conferir a última revisão.{" "}
                    <button onClick={() => void live.refetch()}>Consultar novamente</button>
                  </p>
                )}
                {!locked && (
                  <MetaConnectionNotice
                    pending={pending}
                    canSave={canSave}
                    admin={isAdminUser(session)}
                    checking={assets.isFetching}
                    retry={() => {
                      void qc.invalidateQueries({ queryKey: ["marketing", "ad-connections"] });
                      void actions.refetch();
                      if (selectedConnection) void assets.refetch();
                    }}
                  />
                )}
                {step === 4 && !locked && (
                  <StudioIssues
                    issues={review}
                    onSelect={(i) => showIssue(review[i].path, review[i].message)}
                  />
                )}
                <fieldset
                  disabled={
                    Boolean(locked) ||
                    working ||
                    imageUpload.isPending ||
                    Boolean(scopedAgency && !actions.can("create_draft", scopedAgency))
                  }
                  className="studio-body shrink-0 disabled:opacity-75"
                >
                  {step === 0 && (
                    <StudioCard title="Conta e identidade" icon={Building2}>
                      <Field label="Conexão da Meta">
                        <select
                          className={fieldClass}
                          value={connectionId}
                          name="connectionId"
                          disabled={Boolean(draft)}
                          onChange={(event) => {
                            setConnectionId(event.target.value);
                            setPayload(resetMetaIdentity(payload));
                            setPost(undefined);
                            setApproved(undefined);
                            setDateDrafts({});
                            setErrors({});
                            setSaveFailed(false);
                            imageUpload.reset();
                          }}
                        >
                          <option value="">Selecionar conexão Meta</option>
                          {choices.map((connection) => (
                            <option key={connection.id} value={connection.id!}>
                              {connectionLabel(connection)}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Nome da campanha" error={errors["name"]}>
                        <input
                          className={fieldClass}
                          name="name"
                          aria-invalid={Boolean(errors["name"])}
                          value={payload.name ?? ""}
                          maxLength={150}
                          onChange={(event) => update({ name: event.target.value })}
                        />
                      </Field>
                      <MetaIdentity
                        connection={selectedConnection}
                        assets={library}
                        loading={assets.isFetching}
                        canSave={canSave}
                        canSend={canSend}
                      />
                    </StudioCard>
                  )}
                  {step === 1 && (
                    <>
                      <StudioCard field="destination" title="Destino e objetivo" icon={Target}>
                        <div className="studio-field-grid">
                          {(
                            Object.keys(metaDestinations) as Array<keyof typeof metaDestinations>
                          ).map((key) => {
                            const item = metaDestinations[key];
                            const unavailable =
                              key === "lead_form" && !library?.forms.length
                                ? "Requer formulário mapeado"
                                : key === "instagram_profile" && !library?.instagram
                                  ? "Requer Instagram vinculado"
                                  : key === "whatsapp" && !library?.whatsappAvailable
                                    ? "Requer WhatsApp Business vinculado"
                                    : undefined;
                            const Icon = {
                              website: Globe2,
                              lead_form: ClipboardCheck,
                              instagram_profile: Instagram,
                              whatsapp: MessageCircle,
                              post_engagement: Layers3,
                            }[key];
                            return (
                              <StudioChoice
                                key={key}
                                label={item.label}
                                icon={Icon}
                                detail={unavailable}
                                selected={(payload.destination ?? "website") === key}
                                disabled={Boolean(unavailable)}
                                onClick={() =>
                                  update({
                                    destination: key,
                                    websiteUrl: ["website", "lead_form"].includes(key)
                                      ? payload.websiteUrl
                                      : undefined,
                                    formId: key === "lead_form" ? payload.formId : undefined,
                                    placements: undefined,
                                    publication:
                                      key === "post_engagement" ? payload.publication : undefined,
                                  })
                                }
                              />
                            );
                          })}
                        </div>
                        {payload.destination === "instagram_profile" && library?.instagram && (
                          <p className="text-sm">@{library.instagram.username}</p>
                        )}
                      </StudioCard>
                      {(!payload.destination ||
                        ["website", "lead_form"].includes(payload.destination)) && (
                        <Field label="Endereço HTTPS de destino" error={errors["websiteUrl"]}>
                          <input
                            type="url"
                            className={fieldClass}
                            name="websiteUrl"
                            aria-invalid={Boolean(errors["websiteUrl"])}
                            value={payload.websiteUrl ?? ""}
                            maxLength={2000}
                            placeholder="https://"
                            onChange={(event) => update({ websiteUrl: event.target.value })}
                          />
                        </Field>
                      )}
                      {payload.destination === "lead_form" && (
                        <Field label="Formulário autorizado e mapeado" error={errors["formId"]}>
                          <select
                            className={fieldClass}
                            name="formId"
                            aria-invalid={Boolean(errors["formId"])}
                            value={payload.formId ?? ""}
                            onChange={(event) =>
                              update({ formId: event.target.value || undefined })
                            }
                          >
                            <option value="">Selecionar formulário</option>
                            {library?.forms.map((form) => (
                              <option key={form.id} value={form.id}>
                                {form.name || form.id}
                              </option>
                            ))}
                          </select>
                        </Field>
                      )}
                      <MetaTargetingFields
                        key={connectionId}
                        scope={assetScope}
                        payload={payload}
                        canInstagram={Boolean(library?.instagram)}
                        onChange={update}
                      />
                      <label className="flex min-h-11 items-start gap-3 text-sm">
                        <input
                          type="checkbox"
                          className="mt-1 size-5 shrink-0"
                          name="housingConfirmed"
                          aria-invalid={Boolean(errors["housingConfirmed"])}
                          checked={payload.housingConfirmed === true}
                          onChange={(event) =>
                            update({ housingConfirmed: event.target.checked ? true : undefined })
                          }
                        />
                        Confirmo a categoria especial de anúncios imobiliários (Habitação) para esta
                        campanha no Brasil.
                      </label>
                    </>
                  )}
                  {step === 2 && (
                    <StudioCard title="Orçamento e calendário" icon={Wallet}>
                      <p className="text-sm text-muted-foreground">
                        {verifiedZone
                          ? "Fuso da conta · " + timeZone
                          : "Horário de Brasília para o rascunho. Confira o fuso da conta antes de enviar."}
                      </p>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Tipo de orçamento">
                          <select
                            className={fieldClass}
                            value={payload.budget?.kind ?? "daily"}
                            onChange={(event) =>
                              update({
                                budget: {
                                  ...payload.budget,
                                  kind: event.target.value as "daily" | "lifetime",
                                  currency: "BRL",
                                },
                              })
                            }
                          >
                            <option value="daily">Diário</option>
                            <option value="lifetime">Total do período</option>
                          </select>
                        </Field>
                        <Field label="Valor (R$)" error={errors["budget.amountMinor"]}>
                          <input
                            inputMode="decimal"
                            className={fieldClass}
                            placeholder="50,00"
                            name="budget.amountMinor"
                            aria-invalid={Boolean(errors["budget.amountMinor"])}
                            value={budgetText}
                            onBlur={() => {
                              const cents = brlAmountMinor(budgetText);
                              if (cents)
                                setBudgetText((Number(cents) / 100).toFixed(2).replace(".", ","));
                            }}
                            onChange={(event) => {
                              setBudgetText(event.target.value);
                              update({
                                budget: {
                                  ...payload.budget,
                                  amountMinor: brlAmountMinor(event.target.value),
                                  currency: "BRL",
                                },
                              });
                            }}
                          />
                        </Field>
                        <Field label="Início" error={errors["budget.startTime"]}>
                          <input
                            type="datetime-local"
                            className={fieldClass}
                            name="budget.startTime"
                            aria-invalid={Boolean(errors["budget.startTime"])}
                            value={
                              dateDrafts.startTime ??
                              accountDateTimeInput(payload.budget?.startTime, timeZone)
                            }
                            onInput={(event) => changeDate("startTime", event.currentTarget.value)}
                            onChange={(event) => changeDate("startTime", event.currentTarget.value)}
                          />
                        </Field>
                        <Field
                          error={errors["budget.endTime"]}
                          label={
                            payload.budget?.kind === "lifetime"
                              ? "Término obrigatório"
                              : "Término (opcional)"
                          }
                        >
                          <input
                            type="datetime-local"
                            className={fieldClass}
                            name="budget.endTime"
                            aria-invalid={Boolean(errors["budget.endTime"])}
                            value={
                              dateDrafts.endTime ??
                              accountDateTimeInput(payload.budget?.endTime, timeZone)
                            }
                            onInput={(event) => changeDate("endTime", event.currentTarget.value)}
                            onChange={(event) => changeDate("endTime", event.currentTarget.value)}
                          />
                        </Field>
                      </div>
                    </StudioCard>
                  )}
                  {step === 3 && (
                    <>
                      <Field label="Origem do criativo">
                        <select
                          className={fieldClass}
                          value={payload.destination === "post_engagement" ? "post" : "new"}
                          onChange={(event) => {
                            if (event.target.value === "post")
                              update({
                                destination: "post_engagement",
                                placements: undefined,
                                websiteUrl: undefined,
                                formId: undefined,
                              });
                            else if (payload.destination === "post_engagement")
                              update({
                                destination: "website",
                                publication: undefined,
                                placements: undefined,
                              });
                          }}
                        >
                          <option value="new">Criar um novo criativo</option>
                          <option value="post">Usar publicação existente · Engajamento</option>
                        </select>
                      </Field>
                      {payload.destination === "post_engagement" ? (
                        <>
                          {errors.publication && (
                            <p role="alert" className="text-sm text-destructive">
                              {errors.publication}
                            </p>
                          )}
                          <MetaPublicationPicker
                            key={connectionId}
                            scope={assetScope}
                            canInstagram={Boolean(library?.instagram)}
                            selected={payload.publication}
                            onPreview={setPost}
                            onSelect={(publication) =>
                              update({ publication, placements: undefined })
                            }
                          />
                        </>
                      ) : (
                        <>
                          <StudioCard title="Mídia" icon={ImageIcon}>
                            <AssetGallery
                              assets={(library?.images ?? []).map((i) => ({
                                id: i.hash,
                                name: i.name || i.hash,
                                url: i.url,
                              }))}
                              selected={payload.creative?.imageHash}
                              error={errors["creative.imageHash"]}
                              loading={assets.isLoading}
                              unavailable={
                                !library
                                  ? "A biblioteca estará disponível quando a conta for verificada."
                                  : undefined
                              }
                              onPick={(id) =>
                                update({ creative: { ...payload.creative, imageHash: id } })
                              }
                            />
                            <label
                              className="studio-dropzone cursor-pointer text-sm font-semibold text-primary focus-within:ring-2 focus-within:ring-primary"
                              aria-disabled={!canUpload}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(event) => {
                                event.preventDefault();
                                if (canUpload) {
                                  const file = event.dataTransfer.files[0];
                                  if (file) imageUpload.mutate(file);
                                }
                              }}
                            >
                              <Upload className="size-4" />
                              {imageUpload.isPending
                                ? "Enviando imagem…"
                                : !canUpload
                                  ? "Upload indisponível para esta conexão"
                                  : (selectedImage ? "Substituir imagem" : "Enviar imagem") +
                                    " · JPEG ou PNG até 5 MB"}
                              <input
                                type="file"
                                accept="image/jpeg,image/png"
                                className="sr-only"
                                disabled={!canUpload}
                                onChange={(event) => {
                                  const file = event.target.files?.[0];
                                  if (file) imageUpload.mutate(file);
                                  event.target.value = "";
                                }}
                              />
                            </label>
                            {imageUpload.isSuccess &&
                              imageUpload.data.hash === payload.creative?.imageHash && (
                                <p role="status">Imagem enviada e selecionada.</p>
                              )}
                            {imageUpload.isError && (
                              <p role="alert" className="text-sm text-destructive">
                                Envio não confirmado. Confira a biblioteca antes de repetir. Use
                                JPEG ou PNG de 600 × 600 px ou mais, até 20 MP, de 4:5 a 1,91:1.
                              </p>
                            )}
                          </StudioCard>
                          <StudioCard title="Texto e chamada para ação" icon={ClipboardCheck}>
                            <Field label="Título" error={errors["creative.title"]}>
                              <input
                                className={fieldClass}
                                name="creative.title"
                                aria-invalid={Boolean(errors["creative.title"])}
                                value={payload.creative?.title ?? ""}
                                maxLength={100}
                                onChange={(event) =>
                                  update({
                                    creative: { ...payload.creative, title: event.target.value },
                                  })
                                }
                              />
                            </Field>
                            <Field label="Texto do anúncio" error={errors["creative.message"]}>
                              <textarea
                                className={`${fieldClass} min-h-28`}
                                name="creative.message"
                                aria-invalid={Boolean(errors["creative.message"])}
                                value={payload.creative?.message ?? ""}
                                maxLength={2000}
                                onChange={(event) =>
                                  update({
                                    creative: { ...payload.creative, message: event.target.value },
                                  })
                                }
                              />
                            </Field>
                            {payload.destination === "instagram_profile" ||
                            payload.destination === "whatsapp" ? (
                              <p className="text-sm">
                                Chamada para ação ·{" "}
                                {payload.destination === "instagram_profile"
                                  ? "Ver perfil do Instagram"
                                  : "Enviar mensagem no WhatsApp"}
                              </p>
                            ) : (
                              <Field label="Chamada para ação">
                                <select
                                  className={fieldClass}
                                  value={payload.creative?.callToAction ?? "LEARN_MORE"}
                                  onChange={(event) =>
                                    update({
                                      creative: {
                                        ...payload.creative,
                                        callToAction: event.target.value as
                                          | "LEARN_MORE"
                                          | "CONTACT_US",
                                      },
                                    })
                                  }
                                >
                                  <option value="LEARN_MORE">Saiba mais</option>
                                  <option value="CONTACT_US">Fale conosco</option>
                                </select>
                              </Field>
                            )}
                          </StudioCard>
                        </>
                      )}
                    </>
                  )}
                  {step === 4 && (
                    <>
                      <StudioReviewCard
                        title="Conta e identidade"
                        icon={Building2}
                        onEdit={() => selectStep(0)}
                      >
                        <Review label="Campanha" value={payload.name} />
                        <Review
                          label="Imobiliária e conta"
                          value={`${scopedAgency === "morar" ? "Morar" : scopedAgency === "cordial" ? "Cordial" : "Selecione a imobiliária"} · ${library?.accountId ?? draft?.account_id ?? selectedConnection?.accountId ?? "a definir"}`}
                        />
                        <Review label="Página" value={library?.page.name ?? activePayload.pageId} />
                      </StudioReviewCard>
                      <StudioReviewCard
                        title="Público e destino"
                        icon={MapPin}
                        onEdit={() => selectStep(1)}
                      >
                        <Review
                          label="Destino"
                          value={metaDestinations[payload.destination ?? "website"].label}
                        />
                        <Review
                          label="Localização"
                          value={
                            payload.regions?.map((region) => region.name).join(", ") ||
                            "Brasil inteiro"
                          }
                        />
                        <Review
                          label="Posicionamentos"
                          value={(
                            payload.placements ?? [
                              availableMetaPlacements(
                                payload.destination ?? "website",
                                payload.publication?.platform,
                              )[0],
                            ]
                          )
                            .map((key) => metaPlacementLabels[key])
                            .join(", ")}
                        />
                      </StudioReviewCard>
                      <StudioReviewCard
                        title="Orçamento e calendário"
                        icon={Wallet}
                        onEdit={() => selectStep(2)}
                      >
                        <Review
                          label="Orçamento"
                          value={
                            payload.budget?.amountMinor
                              ? `${(Number(payload.budget.amountMinor) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} · ${payload.budget.kind === "lifetime" ? "total" : "diário"}`
                              : undefined
                          }
                        />
                        <Review
                          label="Início"
                          value={formatStudioDate(
                            accountDateTimeInput(payload.budget?.startTime, timeZone),
                          )}
                        />
                        <Review
                          label="Término"
                          value={
                            formatStudioDate(
                              accountDateTimeInput(payload.budget?.endTime, timeZone),
                            ) ||
                            (payload.budget?.kind === "lifetime" ? "Obrigatório" : "Sem término")
                          }
                        />
                      </StudioReviewCard>
                      <StudioReviewCard
                        title="Criativo e conteúdo"
                        icon={ImageIcon}
                        onEdit={() => selectStep(3)}
                      >
                        {payload.publication ? (
                          <Review
                            label="Publicação original"
                            value={`${payload.publication.platform} · ${payload.publication.id}`}
                          />
                        ) : (
                          <>
                            <Review label="Título" value={payload.creative?.title} />
                            <Review label="Texto" value={payload.creative?.message} />
                          </>
                        )}
                      </StudioReviewCard>
                      {!locked && (
                        <label className="flex min-h-11 items-start gap-3 text-sm">
                          <input
                            className="mt-1 size-5 shrink-0"
                            type="checkbox"
                            disabled={!canSend || issues.length > 0}
                            checked={confirmed && canSend && !issues.length}
                            onChange={(event) =>
                              setApproved(
                                event.target.checked
                                  ? { payload, connection: connectionId }
                                  : undefined,
                              )
                            }
                          />
                          Revisei identidade, destino, orçamento e calendário. Autorizo criar esta
                          revisão pausada na Meta.
                        </label>
                      )}
                    </>
                  )}
                </fieldset>
                {currentDraft?.commands?.map((command) => (
                  <section key={command.id} className="mt-5 border-t pt-4">
                    <h4 className="text-sm font-semibold">Comando · {command.state}</h4>
                    <ul className="mt-2 space-y-2 text-xs">
                      {Object.entries(command.steps).map(([name, result]) => (
                        <li key={name} className="break-all">
                          {name}: {result.state}
                          {result.id ? ` · ID ${result.id}` : ""}
                        </li>
                      ))}
                    </ul>
                    {["uncertain", "partial", "failed", "incerto", "parcial", "falhou"].includes(
                      command.state,
                    ) && (
                      <Button
                        variant="outline"
                        className="mt-3 min-h-11"
                        disabled={recovery.isPending}
                        onClick={() => recovery.mutate(command.id)}
                      >
                        Conferir resultado na Meta
                      </Button>
                    )}
                    {actions.can(
                      command.kind === "create_paused"
                        ? "send_paused"
                        : command.kind === "change_budget"
                          ? "change_budget"
                          : "set_delivery",
                      currentDraft.imobiliaria,
                    ) &&
                      command.draft_revision === currentDraft.revision &&
                      ["failed", "partial"].includes(command.state) &&
                      Object.values(command.steps).every(
                        (result) => result?.state !== "uncertain" && result?.state !== "sending",
                      ) && (
                        <Button
                          variant="outline"
                          className="mt-3 min-h-11"
                          disabled={resume.isPending}
                          onClick={() => resume.mutate(command.id)}
                        >
                          {command.kind === "create_paused"
                            ? "Retomar etapas pendentes · pausado"
                            : command.kind === "change_budget"
                              ? "Retomar alteração de orçamento confirmada"
                              : command.payload.status === "ACTIVE"
                                ? "Retomar ativação confirmada"
                                : "Retomar pausa confirmada"}
                        </Button>
                      )}
                  </section>
                ))}
                {currentDraft &&
                  live.data?.hierarchy &&
                  ["pausado_na_meta", "ativo"].includes(currentDraft.status) && (
                    <DraftManagement
                      draft={currentDraft}
                      range={range}
                      hierarchy={live.data.hierarchy}
                      onRefresh={refresh}
                      onDuplicate={() => {
                        setDraft(null);
                        setPayload({ ...payload, name: `${payload.name ?? "Anúncio"} · cópia` });
                        setDirty(true);
                        setStep(0);
                        setApproved(undefined);
                      }}
                    />
                  )}
              </div>
              <MetaStudioPreview
                payload={payload}
                assets={library}
                url={selectedImage?.url}
                zone={timeZone}
                brand={scopedAgency}
                step={step}
                post={post?.id === payload.publication?.id ? post : undefined}
              />
            </div>
            <footer className="studio-footer">
              <Button
                variant="ghost"
                disabled={step === 0 || submitting}
                onClick={() => selectStep(step - 1)}
                aria-label="Voltar"
              >
                <ArrowLeft className="size-4" />
                <span>Voltar</span>
              </Button>
              {!locked && (
                <Button
                  variant="outline"
                  disabled={submitting || !canSave || !dirty}
                  onClick={() => void saveAnd()}
                  aria-label="Salvar rascunho"
                >
                  <Save className="size-4" />
                  {working && !sending ? (
                    "Salvando…"
                  ) : (
                    <>
                      Salvar<span> rascunho</span>
                    </>
                  )}
                </Button>
              )}
              {step < 4 ? (
                <Button
                  className="ml-auto"
                  disabled={submitting}
                  onClick={() => void saveAnd(step + 1)}
                >
                  Continuar
                  <ArrowRight className="size-4" />
                </Button>
              ) : (
                !locked && (
                  <Button
                    className="ml-auto"
                    disabled={!confirmed || submitting || !canSend || issues.length > 0}
                    onClick={() => void sendPaused()}
                  >
                    <Send className="size-4" />
                    {sending ? "Enviando…" : "Criar pausado na Meta"}
                  </Button>
                )
              )}
            </footer>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
function Field({ label, children, error }: { label: string; children: ReactNode; error?: string }) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      {children}
      {error && <span className="mt-1 block text-xs font-normal text-red-800">{error}</span>}
    </label>
  );
}
function formatStudioDate(value: string) {
  const [date, time] = value.split("T");
  return date && time ? `${date.split("-").reverse().join("/")} · ${time}` : undefined;
}
function Review({ label, value }: { label: string; value?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-foreground/70">{label}</dt>
      <dd className="mt-1 break-words font-semibold">{value || "Pendente"}</dd>
    </div>
  );
}

function DraftManagement({
  draft,
  hierarchy,
  onRefresh,
  onDuplicate,
  range,
}: {
  range: { since: string; until: string };
  draft: MetaAdDraft;
  hierarchy: Array<{
    level: string;
    external_id: string;
    name: string;
    configured_status: string | null;
    effective_status: string | null;
    revision_hash: string;
    read_at: string;
  }>;
  onRefresh: () => void;
  onDuplicate: () => void;
}) {
  const actions = useMarketingActions();
  const refresh = useServerFn(refreshMetaAdDraft),
    delivery = useServerFn(changeMetaAdDelivery),
    budget = useServerFn(changeMetaAdBudget);
  const importCampaign = useServerFn(importDiscoveredMetaCampaign);
  const qc = useQueryClient();
  const importMutation = useMutation({
    mutationFn: async () => {
      const externalId = hierarchy.find((item) => item.level === "campaign")?.external_id;
      if (!externalId) throw new Error("Campanha não confirmada");
      return importCampaign({
        data: {
          connectionId: draft.connection_id,
          accountId: draft.account_id,
          campaignId: externalId,
          imobiliaria: draft.imobiliaria,
          range,
        },
      });
    },
    onSuccess: (result) => {
      if (result.ok) {
        void qc.invalidateQueries({ queryKey: ["marketing", "campaigns"] });
        toast.success("Campanha vinculada à mensuração. A coleta será acompanhada pela fila.");
      } else toast.error(result.message);
    },
    onError: () =>
      toast.error(
        "Não foi possível vincular a campanha à mensuração. Use a importação em Campanhas.",
      ),
  });
  const [action, setAction] = useState<"PAUSED" | "ACTIVE" | "BUDGET" | null>(null),
    [amount, setAmount] = useState("");
  const intent = useRef<{ key: string; id: string } | null>(null);
  const read = useMutation({
    mutationFn: () => refresh({ data: { id: draft.id } }),
    onSuccess: onRefresh,
    onError: () => toast.error("Não foi possível conferir o estado na Meta."),
  });
  const command = useMutation({
    mutationFn: async () => {
      if (!action) throw new Error("Ação ausente");
      const minor = brlAmountMinor(amount);
      const key = `${draft.id}:${draft.revision}:${action}:${minor ?? ""}`;
      if (intent.current?.key !== key) intent.current = { key, id: crypto.randomUUID() };
      const common = {
        draftId: draft.id,
        expectedRevision: draft.revision,
        intentId: intent.current.id,
        expectedRevisions: Object.fromEntries(
          hierarchy.map((item) => [item.level, item.revision_hash]),
        ),
      };
      return action === "BUDGET"
        ? budget({ data: { ...common, amountMinor: minor!, confirmation: "CONFIRM_BUDGET" } })
        : delivery({ data: { ...common, targetStatus: action, confirmation: "CONFIRM_DELIVERY" } });
    },
    onSuccess: (result) => {
      onRefresh();
      setAction(null);
      if (result.state === "failed") intent.current = null;
      if (result.state === "done") {
        intent.current = null;
        toast.success("Alteração confirmada pela Meta.");
      } else toast("Resultado ainda não confirmado. Confira o comando antes de repetir.");
    },
    onError: () => {
      onRefresh();
      setAction(null);
      toast.error("Resultado não confirmado. Consulte o histórico antes de repetir o comando.");
    },
  });
  return (
    <section className="my-5 space-y-3 border-t pt-5">
      <h3 className="font-display text-lg font-semibold">Gerenciar na Meta</h3>
      <div className="space-y-2">
        {hierarchy.map((item) => (
          <div key={item.external_id} className="border-b pb-2 text-xs">
            <p className="break-words font-semibold">
              {item.level} · {item.name}
            </p>
            <p className="mt-1 break-all text-foreground/70">
              ID {item.external_id} · Configurado: {item.configured_status || "—"} ·
              Entrega/revisão: {item.effective_status || "não informada"}
            </p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          className="min-h-11"
          disabled={read.isPending}
          onClick={() => read.mutate()}
        >
          Conferir status na Meta
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          disabled={
            command.isPending ||
            !hierarchy.length ||
            !actions.can("set_delivery", draft.imobiliaria)
          }
          onClick={() => setAction("PAUSED")}
        >
          Pausar
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          disabled={
            command.isPending ||
            !hierarchy.length ||
            !actions.can("set_delivery", draft.imobiliaria)
          }
          onClick={() => setAction("ACTIVE")}
        >
          Reativar
        </Button>
        {draft.imobiliaria !== "morar" && (
          <Button
            variant="outline"
            className="min-h-11"
            disabled={importMutation.isPending}
            onClick={() => importMutation.mutate()}
          >
            Acompanhar resultados
          </Button>
        )}
        <Button
          variant="ghost"
          className="min-h-11"
          disabled={!actions.can("create_draft", draft.imobiliaria)}
          onClick={onDuplicate}
        >
          Duplicar para rascunho
        </Button>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <Field label="Novo orçamento (R$)">
          <input
            className={fieldClass}
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </Field>
        <Button
          variant="outline"
          className="min-h-11"
          disabled={
            !brlAmountMinor(amount) ||
            command.isPending ||
            !hierarchy.length ||
            !actions.can("change_budget", draft.imobiliaria)
          }
          onClick={() => setAction("BUDGET")}
        >
          Revisar alteração
        </Button>
      </div>
      <AlertDialog
        open={action !== null}
        onOpenChange={(open) => {
          if (!open && !command.isPending) setAction(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>
            {action === "ACTIVE"
              ? "Confirmar reativação e possível despesa"
              : action === "PAUSED"
                ? "Confirmar pausa na Meta"
                : "Confirmar alteração de orçamento"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            Conta {draft.account_id} · {draft.imobiliaria} · revisão {draft.revision}.{" "}
            {action === "BUDGET"
              ? `Novo orçamento: R$ ${amount} (${draft.payload.budget?.kind === "lifetime" ? "total" : "diário"}).`
              : `Orçamento: ${draft.payload.budget?.amountMinor ? (Number(draft.payload.budget.amountMinor) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "não informado"} (${draft.payload.budget?.kind === "lifetime" ? "total" : "diário"}).`}{" "}
            {action === "ACTIVE"
              ? "A ativação poderá iniciar a entrega e gerar despesa após a aprovação da Meta."
              : "O estado será conferido antes e depois da operação. Alterações no Ads Manager podem impedir este comando."}
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={command.isPending}>Cancelar</AlertDialogCancel>
            <Button disabled={command.isPending} onClick={() => command.mutate()}>
              {command.isPending ? "Aguardando confirmação…" : "Confirmar na Meta"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
