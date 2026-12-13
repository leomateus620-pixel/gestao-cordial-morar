import { useStudioFocus } from "./useStudioFocus";
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Globe2,
  ImageIcon,
  Layers3,
  MapPin,
  Plus,
  Search,
  Save,
  Upload,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useSession } from "@/lib/auth-mock";
import {
  createPausedGoogleCampaign,
  googleCampaignRegions,
  googleDraftImages,
  googleDraftImageUrls,
  reconcileGoogleCampaign,
  saveGoogleDraft,
  uploadGoogleDraftImage,
  validateGoogleDraft,
} from "@/lib/ads/google-drafts.functions";
import {
  amountMicros,
  emptyGoogleCreative,
  emptyGoogleGroup,
  googleAssetRoles,
  googleCampaignFormats,
  googleDraftProblems,
  googleImageFits,
  initialGoogleDraft,
  type GoogleAdGroup,
  type GoogleAssetRole,
  type GoogleCampaignFormat,
  type GoogleDraftInput,
  type GoogleDraftMedia,
  type GoogleDraftScope,
  type GoogleStoredDraft,
} from "@/lib/ads/google-drafts.model";
import {
  StudioCard,
  StudioChoice,
  StudioFact,
  StudioField,
  StudioReviewCard,
  StudioSteps,
  studioField,
} from "./CampaignStudio";

import { googleSteps as steps, useGoogleDrafts } from "./useGoogleDrafts";
import { GoogleStudioPreview } from "./GoogleStudioPreview";
import { AssetGallery, PreviewSwitch, StudioIssues } from "./StudioPreview";
import { inspectAdImage } from "@/lib/ads/drafts.media";
import { amountLabel } from "@/lib/marketing/studio-model";
const formats = {
  search: { icon: Search, detail: "Títulos e descrições para a Pesquisa Google" },
  display: { icon: ImageIcon, detail: "Imagens e texto para a Rede de Display" },
  performance_max: { icon: Zap, detail: "Grupos de recursos para conversões de leads" },
};

export function GoogleAdWorkspace({
  agency,
  initial,
  accountId,
  onClose,
  onLinked,
}: {
  agency: "cordial" | "morar" | "todas";
  accountId?: string;
  initial?: GoogleStoredDraft;
  onClose: () => void;
  onLinked: (id: string) => void;
}) {
  const qc = useQueryClient();
  const save = useServerFn(saveGoogleDraft);
  const validate = useServerFn(validateGoogleDraft);
  const create = useServerFn(createPausedGoogleCampaign);
  const reconcile = useServerFn(reconcileGoogleCampaign);
  const [choice, setChoice] = useState(initial?.connection_id ?? "");
  const [record, setRecord] = useState<GoogleStoredDraft | null>(initial ?? null);
  const [draft, setDraft] = useState<GoogleDraftInput>(
    () => initial?.payload ?? initialGoogleDraft(),
  );
  const [step, setStep] = useState(() =>
    initial ? (initial.command ? 4 : (googleDraftProblems(initial.payload)[0]?.step ?? 4)) : 0,
  );
  const [preview, setPreview] = useState(false);
  const [adFocus, setAdFocus] = useState("0.0");
  const [uncertain, setUncertain] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [approved, setApproved] = useState<{ draft: GoogleDraftInput; connection: string }>();
  const [dirty, setDirty] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [validated, setValidated] = useState(false);
  const [working, setWorking] = useState(false);
  const running = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { accounts, options, scope, drafts, selected } = useGoogleDrafts(agency, accountId, choice);
  const mismatch = Boolean(
    record &&
    scope &&
    (scope.accountId !== record.account_id ||
      scope.connectionId !== record.connection_id ||
      scope.agency !== record.imobiliaria),
  );
  const connected = Boolean(selected?.connected && !mismatch);
  const consent = approved?.draft === draft && approved.connection === selected?.connectionId;
  const locked = Boolean(record?.command || uncertain || mismatch);
  const focusStep = useStudioFocus(scrollRef, working);
  function selectStep(next: number, path?: string) {
    setPreview(false);
    setStep(next);
    focusStep(path);
  }
  const problems = googleDraftProblems(draft);
  const micros = amountMicros(draft.dailyBudget);
  const activeError = problems.find((problem) => problem.step === step);

  function change(patch: Partial<GoogleDraftInput>) {
    setDraft((current) => ({ ...current, ...patch }));
    setDirty(true);
    setStatus("");
    setSaveFailed(false);
    setValidated(false);
    setApproved(undefined);
    setError("");
  }
  function reset() {
    setRecord(null);
    setSaveFailed(false);
    setAdFocus("0.0");
    setUncertain(false);
    setPreview(false);
    setDraft(initialGoogleDraft());
    setStep(0);
    setDirty(false);
    setApproved(undefined);
    setValidated(false);
    setError("");
    setStatus("");
  }
  function openDraft(saved: GoogleStoredDraft | undefined) {
    if (!saved) return;
    reset();
    setRecord(saved);
    setDraft(saved.payload);
    setChoice(saved.connection_id);
    selectStep(saved.command ? 4 : (googleDraftProblems(saved.payload)[0]?.step ?? 4));
  }
  async function persist() {
    if (!scope) throw new Error("Selecione a conta Google Ads.");
    if (locked) throw new Error("Este rascunho não aceita alterações.");
    if (record && !dirty) return record;
    if (!record && !dirty) throw new Error("Preencha um campo para salvar o rascunho.");
    setSaveFailed(false);
    const saved = await save({
      data: { ...scope, id: record?.id, revision: record?.revision, draft },
    }).catch((reason) => {
      setSaveFailed(true);
      throw reason;
    });
    setChoice(saved.connection_id);
    setRecord(saved);
    setDirty(false);
    setConfirmClose(false);
    setStatus("");
    void qc.invalidateQueries({ queryKey: ["marketing", "google-drafts"] });
    return saved;
  }
  async function run(action: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setWorking(true);
    setError("");
    try {
      await action();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível concluir a operação.");
      setPreview(false);
      if (!activeError) scrollRef.current?.scrollTo({ top: 0 });
    } finally {
      running.current = false;
      setWorking(false);
    }
  }
  async function reflect(
    result: Awaited<ReturnType<typeof reconcileGoogleCampaign>>,
    draftId = record?.id,
  ) {
    const refreshed = await drafts.refetch();
    const saved = refreshed.data?.find((item) => item.id === draftId);
    if (saved) setRecord(saved);
    setUncertain(result.state !== "rejected" && !saved?.command);
    setApproved(undefined);
    if (result.state === "linked" && result.campaignId) {
      setStatus("Campanha pausada e criativos conferidos no Google.");
      await qc.invalidateQueries({ queryKey: ["marketing", "google-overview"] });
      if (record?.command?.state === "linked") {
        onLinked(result.campaignId);
        onClose();
      }
    } else if (result.state === "confirmed") {
      setStatus(
        "Campanha criada. Ainda falta confirmar os vínculos ou atualizar o acompanhamento.",
      );
    } else if (result.state === "rejected") {
      setStatus("O Google recusou a operação. Revise o anúncio antes de enviar.");
      setValidated(false);
    } else {
      setStatus(
        "O Google ainda não confirmou a operação. Use Conferir criação para consultar o resultado.",
      );
    }
  }
  function attemptClose() {
    if (working) return;
    if (dirty) {
      setConfirmClose(true);
      setPreview(false);
      scrollRef.current?.scrollTo({ top: 0 });
    } else onClose();
  }

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) attemptClose();
      }}
    >
      <SheetContent
        data-provider="google"
        className="campaign-studio op-studio op-surface w-full sm:max-w-[min(1160px,97vw)] gap-0 p-0"
        data-preview={preview}
        closeLabel="Fechar assistente Google"
      >
        <SheetHeader className="studio-header text-left">
          <SheetTitle className="font-display text-2xl">Criar campanha no Google Ads</SheetTitle>
          <SheetDescription role="status" data-failed={saveFailed}>
            {record?.command || uncertain
              ? "Acompanhamento do envio"
              : saveFailed
                ? "Falha ao salvar · edição local"
                : working
                  ? "Aguardando confirmação…"
                  : dirty
                    ? "Alterações locais"
                    : record
                      ? "Rascunho salvo · revisão " + record.revision
                      : "Novo rascunho · ainda não salvo"}
          </SheetDescription>
          <PreviewSwitch
            preview={preview}
            onChange={(next) => {
              setPreview(next);
              scrollRef.current?.scrollTo({ top: 0 });
            }}
          />
        </SheetHeader>
        <StudioSteps
          steps={steps}
          active={step}
          onSelect={(i) => {
            if (!working) {
              setError("");
              selectStep(i);
            }
          }}
        />
        <div className="studio-frame" ref={scrollRef}>
          <div className="studio-body" tabIndex={-1}>
            {selected && !connected && (
              <p className="studio-issues" role="status">
                {mismatch
                  ? "A conta do rascunho mudou. Confira o vínculo original."
                  : "Conexão indisponível. Você pode salvar o rascunho. Para validar e enviar, revise a conexão Google."}
              </p>
            )}
            {step === 4 && !locked && (
              <StudioIssues
                issues={problems}
                onSelect={(i) => {
                  setError("");
                  selectStep(problems[i].step, problems[i].path);
                }}
              />
            )}
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/35 bg-destructive/8 p-3 text-sm"
              >
                {error}
              </p>
            )}
            {confirmClose && (
              <StudioCard title="Descartar alterações locais?">
                <div className="studio-inline-actions">
                  <Button variant="outline" onClick={() => setConfirmClose(false)}>
                    Continuar editando
                  </Button>
                  <Button
                    disabled={!scope || working || locked}
                    onClick={() =>
                      void run(async () => {
                        await persist();
                        onClose();
                      })
                    }
                  >
                    Salvar e sair
                  </Button>
                  <Button disabled={working} variant="destructive" onClick={onClose}>
                    Descartar e sair
                  </Button>
                </div>
              </StudioCard>
            )}
            <fieldset disabled={working || locked} className="studio-body border-0 p-0">
              {step === 0 && (
                <>
                  <StudioCard title="Conta de anúncios" icon={Building2}>
                    <StudioField label="Imobiliária e conta">
                      <select
                        className={studioField}
                        value={selected?.connectionId ?? ""}
                        disabled={Boolean(record || (dirty && selected))}
                        onChange={(event) => {
                          setChoice(event.target.value);
                          if (!dirty) reset();
                        }}
                      >
                        <option value="">Selecione uma conta Google</option>
                        {options.map((account) => (
                          <option key={account.connectionId} value={account.connectionId}>
                            {account.agency === "cordial" ? "Cordial" : "Morar"} · {account.label}
                          </option>
                        ))}
                      </select>
                    </StudioField>
                    {accounts.isLoading && (
                      <p role="status" className="text-sm">
                        Consultando contas…
                      </p>
                    )}
                    {accounts.isError && (
                      <p role="alert" className="text-sm">
                        Não foi possível consultar os vínculos Google.
                      </p>
                    )}
                    {accounts.isSuccess && !options.length && (
                      <p className="text-sm">
                        Uma conta Google Ads precisa estar vinculada em Integrações para esta
                        imobiliária.
                      </p>
                    )}
                    {drafts.data?.length && !record && !dirty ? (
                      <StudioField label="Retomar rascunho">
                        <select
                          className={studioField}
                          value=""
                          onChange={(event) =>
                            openDraft(drafts.data?.find((item) => item.id === event.target.value))
                          }
                        >
                          <option value="">Escolha um rascunho salvo</option>
                          {drafts.data.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.payload.name || "Rascunho sem título"}
                              {item.command?.state === "linked"
                                ? " · criado"
                                : item.command
                                  ? " · conferir envio"
                                  : ""}
                            </option>
                          ))}
                        </select>
                      </StudioField>
                    ) : null}
                  </StudioCard>
                  <StudioCard title="Formato da campanha" icon={Layers3}>
                    <div className="studio-field-grid">
                      {(Object.keys(formats) as GoogleCampaignFormat[]).map((format) => (
                        <StudioChoice
                          key={format}
                          label={googleCampaignFormats[format]}
                          detail={formats[format].detail}
                          icon={formats[format].icon}
                          selected={draft.format === format}
                          onClick={() => {
                            if (
                              format === "performance_max" &&
                              draft.groups.some((group) => group.creatives.length > 1)
                            ) {
                              setError(
                                "Para usar Performance Max, reúna os criativos em um conjunto por grupo.",
                              );
                              return;
                            }
                            change({ format });
                          }}
                        />
                      ))}
                    </div>
                    <StudioField label="Nome da campanha">
                      <input
                        className={studioField}
                        name="name"
                        value={draft.name}
                        maxLength={110}
                        onChange={(event) => change({ name: event.target.value })}
                      />
                    </StudioField>
                  </StudioCard>
                </>
              )}
              {step === 1 && (
                <>
                  <StudioCard title="Localização" icon={MapPin}>
                    <p className="text-sm text-muted-foreground">
                      Direcione os anúncios para todo o Brasil ou adicione até 12 cidades e estados.
                    </p>
                    <GoogleLocation
                      scope={connected ? scope : undefined}
                      regions={draft.regions}
                      onChange={(regions) => change({ regions })}
                    />
                  </StudioCard>
                </>
              )}
              {step === 2 && (
                <>
                  <StudioCard title="Orçamento e calendário" icon={Wallet}>
                    <p className="text-sm text-muted-foreground">
                      Datas no fuso da conta, com o dia final incluído. O Google confere a
                      elegibilidade e a moeda ao validar.
                    </p>
                    <div className="studio-field-grid">
                      <StudioField label="Orçamento diário (R$)">
                        <input
                          className={studioField}
                          inputMode="decimal"
                          name="dailyBudget"
                          value={draft.dailyBudget}
                          maxLength={24}
                          placeholder="50,00"
                          onChange={(event) => change({ dailyBudget: event.target.value })}
                        />
                      </StudioField>
                      {draft.format === "performance_max" ? (
                        <StudioFact label="Estratégia">
                          Maximizar conversões · metas da conta
                        </StudioFact>
                      ) : (
                        <StudioField label="Lance máximo por clique (R$)">
                          <input
                            className={studioField}
                            inputMode="decimal"
                            maxLength={24}
                            name="maxCpc"
                            value={draft.maxCpc}
                            placeholder="2,00"
                            onChange={(event) => change({ maxCpc: event.target.value })}
                          />
                        </StudioField>
                      )}
                      <StudioField label="Início">
                        <input
                          className={studioField}
                          type="date"
                          name="startDate"
                          value={draft.startDate}
                          onInput={(event) => change({ startDate: event.currentTarget.value })}
                        />
                      </StudioField>
                      <StudioField label="Término (opcional)">
                        <input
                          className={studioField}
                          type="date"
                          min={draft.startDate || undefined}
                          name="endDate"
                          value={draft.endDate}
                          onInput={(event) => change({ endDate: event.currentTarget.value })}
                        />
                      </StudioField>
                    </div>
                  </StudioCard>
                </>
              )}
              {step === 3 && (
                <>
                  {draft.format !== "search" && (
                    <StudioCard title="Identidade da imobiliária" icon={Building2}>
                      <StudioField label="Nome da empresa">
                        <input
                          className={studioField}
                          maxLength={25}
                          name="businessName"
                          value={draft.businessName}
                          onChange={(event) => change({ businessName: event.target.value })}
                        />
                      </StudioField>
                      {draft.format === "performance_max" && (
                        <GoogleMediaPicker
                          role="logo"
                          path="logo"
                          connected={connected}
                          scope={scope}
                          draftId={record?.id}
                          value={draft.logo ? [draft.logo] : []}
                          onChange={(value) => change({ logo: value.at(-1) })}
                          persist={persist}
                          run={run}
                        />
                      )}
                    </StudioCard>
                  )}
                  {draft.groups.map((group, index) => {
                    const updateGroup = (next: GoogleAdGroup) =>
                      change({
                        groups: draft.groups.map((item, i) => (i === index ? next : item)),
                      });
                    return (
                      <StudioCard
                        key={index}
                        title={
                          draft.format === "performance_max"
                            ? `Grupo de recursos ${index + 1}`
                            : `Grupo de anúncios ${index + 1}`
                        }
                        icon={Layers3}
                        action={
                          draft.groups.length > 1 && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                change({ groups: draft.groups.filter((_, i) => i !== index) })
                              }
                            >
                              Remover grupo
                            </Button>
                          )
                        }
                      >
                        <StudioField label="Nome do grupo">
                          <input
                            className={studioField}
                            maxLength={100}
                            name={`groups.${index}.name`}
                            value={group.name}
                            onChange={(event) =>
                              updateGroup({ ...group, name: event.target.value })
                            }
                          />
                        </StudioField>
                        {draft.format === "search" && (
                          <div className="grid gap-2">
                            {group.keywords.map((word, wordIndex) => (
                              <div
                                className="grid grid-cols-[minmax(0,1fr)_minmax(6rem,9rem)_auto] items-end gap-2"
                                key={wordIndex}
                              >
                                <StudioField label={`Palavra-chave ${wordIndex + 1}`}>
                                  <input
                                    className={studioField}
                                    maxLength={80}
                                    name={`groups.${index}.keyword`}
                                    value={word.text}
                                    onChange={(event) =>
                                      updateGroup({
                                        ...group,
                                        keywords: group.keywords.map((item, i) =>
                                          i === wordIndex
                                            ? { ...item, text: event.target.value }
                                            : item,
                                        ),
                                      })
                                    }
                                  />
                                </StudioField>
                                <StudioField label="Correspondência">
                                  <select
                                    className={studioField}
                                    value={word.match}
                                    onChange={(event) =>
                                      updateGroup({
                                        ...group,
                                        keywords: group.keywords.map((item, i) =>
                                          i === wordIndex
                                            ? {
                                                ...item,
                                                match: event.target.value as typeof word.match,
                                              }
                                            : item,
                                        ),
                                      })
                                    }
                                  >
                                    <option value="PHRASE">Frase</option>
                                    <option value="EXACT">Exata</option>
                                    <option value="BROAD">Ampla</option>
                                  </select>
                                </StudioField>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Remover palavra-chave ${wordIndex + 1}`}
                                  onClick={() =>
                                    updateGroup({
                                      ...group,
                                      keywords: group.keywords.filter((_, i) => i !== wordIndex),
                                    })
                                  }
                                >
                                  <X size={16} />
                                </Button>
                              </div>
                            ))}
                            <Button
                              variant="outline"
                              size="sm"
                              className="justify-self-start"
                              disabled={group.keywords.length >= 30}
                              onClick={() =>
                                updateGroup({
                                  ...group,
                                  keywords: [...group.keywords, { text: "", match: "PHRASE" }],
                                })
                              }
                            >
                              <Plus size={15} />
                              Palavra-chave
                            </Button>
                          </div>
                        )}
                        {group.creatives.map((ad, adIndex) => {
                          const updateAd = (patch: Partial<typeof ad>) =>
                            updateGroup({
                              ...group,
                              creatives: group.creatives.map((item, i) =>
                                i === adIndex ? { ...item, ...patch } : item,
                              ),
                            });
                          return (
                            <section
                              className="grid min-w-0 grid-cols-1 gap-3 rounded-xl border bg-background/65 p-3"
                              onFocusCapture={() => setAdFocus(index + "." + adIndex)}
                              key={adIndex}
                            >
                              <header className="flex items-center justify-between gap-2">
                                <h4 className="font-semibold">
                                  {draft.format === "performance_max"
                                    ? "Recursos do grupo"
                                    : `Anúncio ${adIndex + 1}`}
                                </h4>
                                {group.creatives.length > 1 && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      updateGroup({
                                        ...group,
                                        creatives: group.creatives.filter((_, i) => i !== adIndex),
                                      })
                                    }
                                  >
                                    Remover anúncio
                                  </Button>
                                )}
                              </header>
                              <StudioField label="Página de destino">
                                <input
                                  className={studioField}
                                  type="url"
                                  maxLength={1500}
                                  name={`groups.${index}.${adIndex}.finalUrl`}
                                  value={ad.finalUrl}
                                  placeholder="https://"
                                  onChange={(event) => updateAd({ finalUrl: event.target.value })}
                                />
                              </StudioField>
                              <TextItems
                                label="Título"
                                path={`groups.${index}.${adIndex}.headlines`}
                                values={ad.headlines}
                                maxLength={30}
                                limit={draft.format === "search" ? 15 : 5}
                                onChange={(headlines) => updateAd({ headlines })}
                              />
                              {draft.format !== "search" && (
                                <StudioField label="Título longo">
                                  <input
                                    className={studioField}
                                    maxLength={90}
                                    name={`groups.${index}.${adIndex}.longHeadline`}
                                    value={ad.longHeadline}
                                    onChange={(event) =>
                                      updateAd({ longHeadline: event.target.value })
                                    }
                                  />
                                </StudioField>
                              )}
                              <TextItems
                                label="Descrição"
                                path={`groups.${index}.${adIndex}.descriptions`}
                                values={ad.descriptions}
                                maxLength={90}
                                limit={draft.format === "search" ? 4 : 5}
                                onChange={(descriptions) => updateAd({ descriptions })}
                              />
                              {draft.format !== "search" &&
                                (["landscape", "square"] as const).map((role) => (
                                  <GoogleMediaPicker
                                    key={role}
                                    role={role}
                                    path={`groups.${index}.${adIndex}.${role}`}
                                    connected={connected}
                                    scope={scope}
                                    draftId={record?.id}
                                    value={ad.media.filter((asset) => asset.role === role)}
                                    persist={persist}
                                    run={run}
                                    onChange={(value) =>
                                      updateAd({
                                        media: [
                                          ...ad.media.filter((asset) => asset.role !== role),
                                          ...value,
                                        ],
                                      })
                                    }
                                  />
                                ))}
                            </section>
                          );
                        })}
                        {draft.format !== "performance_max" && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="justify-self-start"
                            disabled={group.creatives.length >= 4}
                            onClick={() =>
                              updateGroup({
                                ...group,
                                creatives: [...group.creatives, emptyGoogleCreative()],
                              })
                            }
                          >
                            <Plus size={15} />
                            Adicionar anúncio
                          </Button>
                        )}
                      </StudioCard>
                    );
                  })}
                  <Button
                    type="button"
                    variant="outline"
                    className="justify-self-start"
                    disabled={draft.groups.length >= 6}
                    onClick={() => change({ groups: [...draft.groups, emptyGoogleGroup()] })}
                  >
                    <Plus size={16} />
                    Adicionar grupo
                  </Button>
                </>
              )}
            </fieldset>
            {step === 4 && (
              <>
                <StudioReviewCard title="Campanha" icon={Building2} onEdit={() => selectStep(0)}>
                  <StudioFact label="Nome">{draft.name}</StudioFact>
                  <StudioFact label="Conta">{selected?.label}</StudioFact>
                  <StudioFact label="Formato">{googleCampaignFormats[draft.format]}</StudioFact>
                </StudioReviewCard>
                <StudioReviewCard
                  title="Público e região"
                  icon={MapPin}
                  onEdit={() => selectStep(1)}
                >
                  <StudioFact label="Localização">
                    {draft.regions.map((region) => region.name).join(", ") || "Brasil"}
                  </StudioFact>
                </StudioReviewCard>
                <StudioReviewCard
                  title="Orçamento e calendário"
                  icon={Wallet}
                  onEdit={() => selectStep(2)}
                >
                  <StudioFact label="Orçamento diário">
                    {micros ? amountLabel(Number(BigInt(micros) / 10000n)) : "Pendente"}
                  </StudioFact>
                  <StudioFact label="Início">
                    {draft.startDate.split("-").reverse().join("/")}
                  </StudioFact>
                  <StudioFact label="Término">
                    {draft.endDate
                      ? draft.endDate.split("-").reverse().join("/")
                      : "Sem data final"}
                  </StudioFact>
                </StudioReviewCard>
                <StudioReviewCard
                  title="Grupos e criativos"
                  icon={Layers3}
                  onEdit={() => selectStep(3)}
                >
                  {draft.groups.flatMap((group, index) =>
                    group.creatives.map((creative, position) => (
                      <StudioFact
                        key={`${index}-${position}`}
                        label={`${group.name || `Grupo ${index + 1}`} · ${position + 1}`}
                      >
                        <strong className="block">
                          {creative.headlines[0] || "Criativo sem título"}
                        </strong>
                        {creative.finalUrl && (
                          <span className="block text-muted-foreground">{creative.finalUrl}</span>
                        )}
                        {draft.format !== "search" && creative.media.length > 0 && (
                          <span className="block text-muted-foreground">
                            {creative.media.map((image) => image.label).join(" · ")}
                          </span>
                        )}
                      </StudioFact>
                    )),
                  )}
                  {draft.format === "performance_max" && draft.logo && (
                    <StudioFact label="Logotipo">{draft.logo.label}</StudioFact>
                  )}
                </StudioReviewCard>
                {!locked && (
                  <StudioCard title="Enviar pausada" icon={ClipboardCheck}>
                    <label className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="noEUPoliticalAdvertising"
                        disabled={working}
                        checked={draft.noEUPoliticalAdvertising}
                        onChange={(event) =>
                          change({ noEUPoliticalAdvertising: event.target.checked })
                        }
                      />{" "}
                      Esta campanha não contém publicidade política para a União Europeia.
                    </label>
                    <label className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        disabled={working || !connected || problems.length > 0}
                        checked={consent && connected && !problems.length}
                        onChange={(event) =>
                          setApproved(
                            event.target.checked && selected
                              ? { draft, connection: selected.connectionId }
                              : undefined,
                          )
                        }
                      />{" "}
                      Conferi a conta, o orçamento e os criativos. Autorizo a criação pausada no
                      Google Ads.
                    </label>
                    {validated && (
                      <p role="status" className="flex items-center gap-2 text-sm">
                        <CheckCircle2 size={17} /> Validação aceita pelo Google Ads.
                      </p>
                    )}
                  </StudioCard>
                )}
              </>
            )}
            {status && (
              <p role="status" className="text-sm text-muted-foreground">
                {status}
              </p>
            )}
          </div>
          <GoogleStudioPreview
            draft={draft}
            scope={scope}
            draftId={record?.id}
            focus={adFocus}
            onSelect={setAdFocus}
            connected={connected}
          />
        </div>
        <footer className="studio-footer" data-review={step === 4 && !locked}>
          <Button
            variant="ghost"
            disabled={step === 0 || working}
            aria-label="Voltar"
            onClick={() => {
              setError("");
              selectStep(step - 1);
            }}
          >
            <ArrowLeft size={16} />
            <span>Voltar</span>
          </Button>
          {!locked && (
            <Button
              variant="outline"
              disabled={!scope || working || !dirty}
              aria-label="Salvar rascunho"
              onClick={() =>
                void run(async () => {
                  await persist();
                })
              }
            >
              <Save size={16} />
              Salvar<span> rascunho</span>
            </Button>
          )}
          {step < 4 ? (
            <Button
              className="ml-auto"
              disabled={!scope || working}
              onClick={() =>
                void run(async () => {
                  if (!locked && activeError) {
                    selectStep(activeError.step, activeError.path);
                    throw new Error(activeError.message);
                  }
                  if (!locked && dirty) await persist();
                  selectStep(step + 1);
                })
              }
            >
              Continuar
              <ArrowRight size={16} />
            </Button>
          ) : locked ? (
            <Button
              className="ml-auto"
              disabled={working}
              onClick={() =>
                void run(async () => {
                  if (record) await reflect(await reconcile({ data: { id: record.id } }));
                })
              }
            >
              {record?.command?.state === "linked" ? "Abrir campanha" : "Conferir criação"}
            </Button>
          ) : (
            <>
              <Button
                className="ml-auto"
                variant="outline"
                disabled={!scope || !connected || working}
                onClick={() =>
                  void run(async () => {
                    if (problems.length) {
                      selectStep(problems[0].step, problems[0].path);
                      throw new Error(problems[0].message);
                    }
                    const saved = await persist();
                    await validate({ data: { id: saved.id, revision: saved.revision } });
                    setValidated(true);
                  })
                }
              >
                Validar no Google
              </Button>
              <Button
                disabled={!scope || !connected || !consent || working || problems.length > 0}
                onClick={() =>
                  void run(async () => {
                    if (problems.length) {
                      selectStep(problems[0].step, problems[0].path);
                      throw new Error(problems[0].message);
                    }
                    const saved = await persist();
                    setApproved(undefined);
                    setUncertain(true);
                    try {
                      const result = await create({
                        data: { id: saved.id, revision: saved.revision, confirmed: true },
                      });
                      await reflect(result, saved.id);
                    } catch {
                      void drafts.refetch();
                      throw new Error(
                        "Envio sem confirmação. Confira o resultado antes de repetir.",
                      );
                    }
                  })
                }
              >
                {working ? "Aguarde…" : "Criar pausada"}
              </Button>
            </>
          )}
        </footer>
      </SheetContent>
    </Sheet>
  );
}

function TextItems({
  path,
  label,
  values,
  limit,
  maxLength,
  onChange,
}: {
  label: string;
  path: string;
  values: string[];
  limit: number;
  maxLength: number;
  onChange: (values: string[]) => void;
}) {
  return (
    <div className="grid gap-2">
      {values.map((value, index) => (
        <div key={index} className="flex items-end gap-1">
          <StudioField
            className="flex-1"
            label={`${label} ${index + 1} · ${value.length}/${maxLength}`}
          >
            <input
              className={studioField}
              name={
                index ===
                Math.max(
                  0,
                  values.findIndex((v) => !v.trim()),
                )
                  ? path
                  : undefined
              }
              value={value}
              maxLength={maxLength}
              onChange={(event) =>
                onChange(values.map((text, i) => (i === index ? event.target.value : text)))
              }
            />
          </StudioField>
          {values.length > 1 && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remover ${label.toLowerCase()} ${index + 1}`}
              onClick={() => onChange(values.filter((_, i) => i !== index))}
            >
              <X size={16} />
            </Button>
          )}
        </div>
      ))}
      <Button
        variant="outline"
        size="sm"
        className="justify-self-start"
        disabled={values.length >= limit}
        onClick={() => onChange([...values, ""])}
      >
        <Plus size={15} />
        {label}
      </Button>
    </div>
  );
}

function GoogleLocation({
  scope,
  regions,
  onChange,
}: {
  scope?: GoogleDraftScope;
  regions: GoogleDraftInput["regions"];
  onChange: (regions: GoogleDraftInput["regions"]) => void;
}) {
  const [query, setQuery] = useState("");
  const find = useServerFn(googleCampaignRegions);
  const search = useMutation({
    mutationFn: (input: string) => find({ data: { ...scope!, query: input } }),
  });
  return (
    <>
      <StudioChoice
        label="Brasil inteiro"
        icon={Globe2}
        selected={!regions.length}
        onClick={() => onChange([])}
      />
      <div className="studio-inline-actions items-end">
        <StudioField label="Buscar cidade ou estado" className="flex-1">
          <input
            className={studioField}
            placeholder="Ex. Santa Rosa"
            maxLength={80}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              search.reset();
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && scope && query.trim().length > 1) {
                event.preventDefault();
                search.mutate(query.trim());
              }
            }}
          />
        </StudioField>
        <Button
          variant="outline"
          disabled={!scope || query.trim().length < 2 || search.isPending}
          onClick={() => search.mutate(query.trim())}
        >
          <Search size={16} />
          Buscar
        </Button>
      </div>
      {search.isError && (
        <p role="alert" className="text-sm">
          Não foi possível consultar as localidades.
        </p>
      )}
      {search.isSuccess && !search.data.length && (
        <p role="status" className="text-sm">
          Nenhuma localidade encontrada.
        </p>
      )}
      <div className="studio-inline-actions">
        {search.data
          ?.filter((option) => !regions.some((item) => item.id === option.id))
          .map((option) => (
            <Button
              key={option.id}
              size="sm"
              variant="outline"
              disabled={regions.length >= 12}
              onClick={() => onChange([...regions, option])}
            >
              <Plus size={14} />
              {option.name}
            </Button>
          ))}
        {regions.map((region) => (
          <Button
            key={region.id}
            size="sm"
            variant="secondary"
            aria-label={`Remover ${region.name}`}
            onClick={() => onChange(regions.filter((item) => item.id !== region.id))}
          >
            {region.name}
            <X size={15} />
          </Button>
        ))}
      </div>
    </>
  );
}

function GoogleMediaPicker({
  path,
  connected,
  scope,
  draftId,
  role,
  value,
  onChange,
  persist,
  run,
}: {
  scope?: GoogleDraftScope;
  draftId?: string;
  role: GoogleAssetRole;
  path: string;
  connected: boolean;
  value: GoogleDraftMedia[];
  onChange: (value: GoogleDraftMedia[]) => void;
  persist: () => Promise<GoogleStoredDraft>;
  run: (action: () => Promise<void>) => Promise<void>;
}) {
  const session = useSession();
  const [browse, setBrowse] = useState(false);
  const [localUrls, setLocalUrls] = useState<Record<string, string>>({});
  const list = useServerFn(googleDraftImages);
  const upload = useServerFn(uploadGoogleDraftImage);
  const sign = useServerFn(googleDraftImageUrls);
  const uploaded = value.filter((item) => item.ref.startsWith("upload:")).map((item) => item.ref);
  const providerAssets = useQuery({
    queryKey: ["marketing", "google-draft-library", session?.id, session?.perfil, scope],
    enabled: Boolean(
      connected && scope && (browse || value.some((item) => item.ref.startsWith("asset:"))),
    ),
    queryFn: () => list({ data: scope! }),
    retry: false,
    staleTime: 300000,
  });
  const signed = useQuery({
    queryKey: ["marketing", "google-draft-media", session?.id, session?.perfil, draftId, uploaded],
    enabled: Boolean(draftId && uploaded.length),
    queryFn: () => sign({ data: { draftId: draftId!, refs: uploaded } }),
    staleTime: 600000,
  });
  const append = (media: GoogleDraftMedia) =>
    onChange(
      role === "logo" ? [media] : [...value.filter((item) => item.ref !== media.ref), media],
    );
  async function fileSelected(file?: File) {
    if (!file || !scope) return;
    await run(async () => {
      if (file.size > 5 * 1024 * 1024 || !["image/png", "image/jpeg"].includes(file.type))
        throw new Error("Selecione JPEG ou PNG com até 5 MB.");
      const size = inspectAdImage(new Uint8Array(await file.arrayBuffer()));
      if (!googleImageFits(role, size.width, size.height))
        throw new Error(
          "O tamanho ou a proporção não serve para " +
            googleAssetRoles[role].toLocaleLowerCase("pt-BR") +
            ".",
        );
      const image = await createImageBitmap(file);
      image.close();
      const saved = await persist();
      const form = new FormData();
      form.set("draftId", saved.id);
      form.set("role", role);
      form.set("file", file);
      const result = await upload({ data: form });
      if (result.url) setLocalUrls((current) => ({ ...current, [result.asset.ref]: result.url! }));
      append(result.asset);
    });
  }
  const options = providerAssets.data?.filter((image) =>
    googleImageFits(role, image.width, image.height),
  );
  return (
    <section
      className="studio-dropzone"
      data-field={path}
      tabIndex={-1}
      aria-label={googleAssetRoles[role]}
      onDragOver={(event) => {
        if (scope) event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        if (scope && !event.currentTarget.closest("fieldset:disabled")) {
          void fileSelected(event.dataTransfer.files[0]);
        }
      }}
    >
      <p className="text-sm font-semibold">{googleAssetRoles[role]}</p>
      <div className="studio-inline-actions">
        <label className="relative flex min-h-9 cursor-pointer items-center gap-2 rounded-md border px-2 text-sm focus-within:ring-2 focus-within:ring-primary">
          <Upload size={15} aria-hidden="true" />
          Enviar imagem
          <input
            type="file"
            className="sr-only"
            accept="image/jpeg,image/png"
            disabled={!scope}
            aria-label={`Enviar ${googleAssetRoles[role].toLowerCase()}`}
            onChange={(event) => {
              void fileSelected(event.currentTarget.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
        </label>
        <Button
          variant="outline"
          size="sm"
          disabled={!scope || !connected}
          onClick={() => setBrowse((previous) => !previous)}
          aria-expanded={browse}
        >
          Biblioteca Google
        </Button>
      </div>
      {browse && (
        <AssetGallery
          name={path}
          assets={(options ?? []).map((item) => ({
            id: item.id,
            name: `${item.label} · ${item.width}×${item.height}`,
            url: item.url,
          }))}
          loading={providerAssets.isFetching}
          selected={value.at(-1)?.ref.replace(/^asset:/, "")}
          onPick={(id) => {
            const asset = options?.find((item) => item.id === id);
            if (asset) append({ role, ref: "asset:" + id, label: asset.label });
          }}
        />
      )}
      {providerAssets.isError && (
        <p role="alert" className="text-sm">
          Biblioteca Google indisponível.
        </p>
      )}
      {value.length > 0 && (
        <div className="studio-media-grid">
          {value.map((asset) => {
            const url =
              localUrls[asset.ref] ||
              signed.data?.find((item) => item.ref === asset.ref)?.url ||
              providerAssets.data?.find((item) => `asset:${item.id}` === asset.ref)?.url;
            return (
              <figure className="grid gap-1 rounded-md border p-2" key={asset.ref}>
                {url && <img src={url} alt="" referrerPolicy="no-referrer" />}
                <figcaption className="break-all text-xs">{asset.label}</figcaption>
                <Button
                  size="sm"
                  variant="ghost"
                  className="justify-self-start"
                  onClick={() => onChange(value.filter((item) => item.ref !== asset.ref))}
                >
                  Remover imagem
                </Button>
              </figure>
            );
          })}
        </div>
      )}
    </section>
  );
}
