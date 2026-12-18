import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2 } from "lucide-react";
import { RequireModuleAccess } from "@/components/auth/RequireModuleAccess";
import {
  PropertyForm,
  emptyPropertyValues,
  type PropertyFormValues,
} from "@/components/imoveis/PropertyForm";
import {
  useCreateImovel,
  useFinalizeRegistration,
  useImoveisFacets,
  useIncompleteRegistrations,
  usePropertyDetail,
} from "@/hooks/useImoveis";
import { usePlacaPhotoActions } from "@/hooks/usePlacaPhoto";
import { usePropertyImages } from "@/hooks/usePropertyMedia";
import {
  PropertyAgencyStep,
  emptyAgencyStepState,
  type AgencyStepState,
} from "@/components/imoveis/PropertyAgencyStep";
import { PropertyDriveStep } from "@/components/imoveis/PropertyDriveStep";
import { usePropertyDrive } from "@/hooks/usePropertyDrive";

import { useSession } from "@/lib/auth-mock";
import { canAccessModule } from "@/lib/access-control";
import { usePropertyCodeReservation } from "@/hooks/usePropertyCode";
import { PropertyAdReview, PropertyAdTextStep } from "@/components/imoveis/PropertyAdReview";
import { getRegistrationAd, saveRegistrationAd } from "@/lib/imoveis/registration-ad.functions";
import { normalizeDestinations } from "@/lib/imoveis/destinations";
import type { AdDraftState } from "@/lib/imoveis/registration-ad";
import { useRegistrationAd } from "@/hooks/useRegistrationAd";
import type { PropertyCarteira, PropertyDetail } from "@/types/property";

export const Route = createFileRoute("/_app/imoveis/novo")({
  validateSearch: (search: Record<string, unknown>): { rascunho?: string } =>
    typeof search.rascunho === "string" && search.rascunho ? { rascunho: search.rascunho } : {},
  head: () => ({
    meta: [
      { title: "Novo imóvel — Gestão Cordial" },
      {
        name: "description",
        content: "Cadastro completo de imóvel com publicação nos sites Cordial e Morar.",
      },
      { property: "og:title", content: "Novo imóvel — Gestão Cordial" },
      {
        property: "og:description",
        content: "Cadastro completo de imóvel com publicação nos sites Cordial e Morar.",
      },
    ],
  }),
  component: () => (
    <RequireModuleAccess module="imoveis">
      <NovoImovelEntry />
    </RequireModuleAccess>
  ),
});

const carteiraLabels: Record<string, string> = { cordial: "Cordial", morar: "Morar" };

function destinosLabel(destinos: PropertyCarteira[]) {
  return destinos.map((d) => carteiraLabels[d] ?? d).join(" e ");
}

function toFormValues(detail: PropertyDetail): PropertyFormValues {
  const base = emptyPropertyValues();
  const values = { ...base };
  for (const key of Object.keys(base) as Array<keyof PropertyFormValues>) {
    const value = (detail as unknown as Record<string, unknown>)[key];
    if (value !== undefined && value !== null) (values as Record<string, unknown>)[key] = value;
  }
  return values;
}

const REVIEW_STEP = 8;

/** "Concluir cadastro": reabre o assistente sobre o rascunho existente. */
function NovoImovelEntry() {
  const { rascunho } = Route.useSearch();
  const navigate = useNavigate();
  const session = useSession();
  const [startedId, setStartedId] = useState<string | null>(null);
  const resumeId = rascunho && rascunho !== startedId ? rascunho : undefined;
  const detail = usePropertyDetail(resumeId);
  const loadAd = useServerFn(getRegistrationAd);
  const saved = useQuery({
    queryKey: ["anuncio-cadastro", session?.id, resumeId],
    queryFn: () => loadAd({ data: { propertyId: resumeId! } }),
    enabled: !!resumeId && !!session,
    staleTime: 0,
  });

  if (!resumeId)
    return (
      <NovoImovelPage
        key="novo"
        onDraftReady={(id) => {
          setStartedId(id);
          void navigate({
            to: "/imoveis/novo",
            search: { rascunho: id },
            replace: true,
            ignoreBlocker: true,
          });
        }}
      />
    );
  if (detail.isLoading || saved.isLoading) {
    return (
      <div className="flex items-center gap-2 p-6 text-sm text-foreground/60">
        <Loader2 className="size-4 animate-spin" /> Abrindo o cadastro…
      </div>
    );
  }
  if (!detail.data || !saved.data || saved.data.completed) {
    return (
      <div className="space-y-2 p-6 text-sm">
        <p>
          {saved.data?.completed
            ? "Este cadastro já foi concluído."
            : "Não foi possível abrir o rascunho."}
        </p>
        <Link className="font-semibold text-primary" to="/imoveis">
          Voltar aos imóveis
        </Link>
      </div>
    );
  }
  return <NovoImovelPage key={detail.data.id} resume={detail.data} savedReview={saved.data} />;
}

function NovoImovelPage({
  resume,
  savedReview,
  onDraftReady,
}: {
  resume?: PropertyDetail;
  savedReview?: AdDraftState;
  onDraftReady?: (id: string) => void;
}) {
  const navigate = useNavigate();
  const create = useCreateImovel();
  const facets = useImoveisFacets();
  const finalize = useFinalizeRegistration();
  const pendentes = useIncompleteRegistrations(!resume);
  const codes = usePropertyCodeReservation();
  const session = useSession();
  const placaPhoto = usePlacaPhotoActions();
  const canRegisterAgency = !!session && canAccessModule(session, "agenciamentos");
  const [agency, setAgency] = useState<AgencyStepState>(() => emptyAgencyStepState("venda"));
  const [destinos, setDestinos] = useState<PropertyCarteira[]>(() =>
    normalizeDestinations(savedReview?.draft?.targets),
  );
  // "Concluir cadastro": a etapa de agenciamento volta com o que já foi salvo.
  useEffect(() => {
    if (!resume?.id) return;
    let alive = true;
    void (async () => {
      const { supabase } = await import("@/integrations/supabase/client");
      const { agencyStepFromRow } = await import("@/lib/agenciamentos/agency-merge");
      const { data } = await supabase
        .from("agenciamentos")
        .select("*")
        .eq("property_id", resume.id)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (!alive || !data) return;
      const saved = agencyStepFromRow(data as Record<string, unknown>);
      setAgency((prev) => ({
        ...prev,
        enabled: true,
        finalidadeTouched: true,
        finalidade: (saved.finalidade as AgencyStepState["finalidade"]) ?? prev.finalidade,
        descricao: saved.descricao,
        checklist: saved.checklist,
      }));
    })();
    return () => {
      alive = false;
    };
  }, [resume?.id]);
  /** Publicar é a ação padrão da última etapa: os destinos vêm da Etapa 1. */
  const publicar = destinos.length > 0;
  // Rascunho criado sob demanda para que as fotos da etapa 6 tenham onde ser anexadas.
  const [draftId, setDraftId] = useState<string | null>(resume?.id ?? null);
  const [initialValues] = useState<PropertyFormValues>(() => ({
    ...(resume ? toFormValues(resume) : emptyPropertyValues()),
    ...savedReview?.draft?.values,
  }));
  const [formValues, setFormValues] = useState(initialValues);
  const [step, setStep] = useState(savedReview?.draft ? REVIEW_STEP : 0);
  const ad = useRegistrationAd(
    formValues,
    destinos,
    step,
    REVIEW_STEP,
    savedReview,
    resume?.descricaoImovel ?? null,
  );
  const loadDraft = useServerFn(getRegistrationAd);
  const saveDraft = useServerFn(saveRegistrationAd);
  const qc = useQueryClient();
  const [savingDraft, setSavingDraft] = useState(false);
  /** Concluído: não avisa mais ao sair. */
  const finished = useRef(false);
  /** Chave da intenção de cadastro: vale para todo este formulário aberto. */
  const intentKey = useRef<string>(crypto.randomUUID());
  /** Criação em andamento: duplo clique reaproveita a mesma chamada. */
  const draftPromise = useRef<Promise<string | null> | null>(null);
  const images = usePropertyImages(draftId ?? undefined);
  const fotosProntas = (images.data ?? []).filter(
    (image) => image.processingStatus === "ready" || image.processingStatus === "legacy",
  ).length;
  const drive = usePropertyDrive(draftId ?? undefined);
  /** Uma reserva ativa por provedor: retry/duplo clique substitui, nunca duplica. */
  const reservationIds = useRef<Partial<Record<PropertyCarteira, string>>>({});
  const latestValues = useRef<PropertyFormValues>(initialValues);
  /** Enquanto o imóvel não é salvo de verdade, as reservas continuam devolvíveis. */
  const committed = useRef(false);
  const releasePending = codes.releasePending;

  /** Sair do cadastro sem concluir devolve os códigos para a fila. */
  function releaseCodesIfPending() {
    if (committed.current) return;
    const ids = Object.values(reservationIds.current).filter(Boolean) as string[];
    if (!ids.length) return;
    reservationIds.current = {};
    void releasePending(ids).catch(() => {
      // A rotina periódica devolve o número mesmo se esta chamada falhar.
    });
  }

  useEffect(() => releaseCodesIfPending, []);

  useEffect(() => {
    const handler = () => releaseCodesIfPending();
    window.addEventListener("pagehide", handler);
    return () => window.removeEventListener("pagehide", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function ensureDraft(): Promise<string | null> {
    if (draftId) return draftId;
    // Uma única promessa em andamento: dois cliques compartilham a mesma criação.
    if (draftPromise.current) return draftPromise.current;
    draftPromise.current = (async () => {
      try {
        // O rascunho existe só para anexar fotos/arquivos: ele nunca guarda o
        // código da imobiliária, senão um cadastro abandonado queimaria o número.
        // `clientIntentKey` garante que retry/repetição devolva o MESMO imóvel.
        const property = await create.mutateAsync({
          ...latestValues.current,
          codigoCordial: null,
          codigoMorar: null,
          descricaoImovel: null,
          clientIntentKey: intentKey.current,
          asDraft: true,
        });
        setDraftId(property.id);
        onDraftReady?.(property.id);
        return property.id;
      } catch (err) {
        toast.error((err as Error)?.message ?? "Não foi possível salvar o rascunho.");
        draftPromise.current = null;
        return null;
      }
    })();
    return draftPromise.current;
  }

  /** Aviso ao fechar/recarregar a aba com cadastro pendente. */
  useEffect(() => {
    if (!draftId) return;
    const handler = (event: BeforeUnloadEvent) => {
      if (finished.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [draftId]);

  function confirmLeave(): boolean {
    if (!draftId || finished.current) return true;
    return window.confirm(
      'Este cadastro ainda não foi concluído: o imóvel fica como rascunho, sem agenciamento e sem ir para os sites. Sair mesmo assim? Você pode continuar depois pelo botão "Concluir cadastro".',
    );
  }

  async function handleSaveDraft(values: PropertyFormValues) {
    setSavingDraft(true);
    try {
      const propertyId = await ensureDraft();
      if (!propertyId) return;
      const state = ad.draftState ?? (await loadDraft({ data: { propertyId } }));
      const draft = {
        values,
        targets: normalizeDestinations(destinos),
        text: ad.text,
        basedOn: ad.basedOn,
      };
      const saved = await saveDraft({
        data: {
          propertyId,
          version: state.version,
          propertyRevision: state.propertyRevision,
          draft,
        },
      });
      ad.setDraftState({ ...saved, draft, completed: false });
      void qc.invalidateQueries({ queryKey: ["anuncio-cadastro", session?.id, propertyId] });
      void qc.invalidateQueries({ queryKey: ["cadastros-nao-concluidos"] });
      toast.success("Rascunho salvo. Você pode continuar a revisão depois.");
    } catch (err) {
      toast.error((err as Error)?.message ?? "Não foi possível salvar o rascunho.");
    } finally {
      setSavingDraft(false);
    }
  }

  async function handleSubmit(values: PropertyFormValues) {
    if (!ad.preview || !ad.canApprove) return;
    // Texto gerado por cima de uma descrição escrita à mão: só com confirmação.
    if (
      ad.replacesExisting &&
      ad.text.source !== "manual" &&
      !window.confirm(
        "Substituir a descrição atual?\n\nEste imóvel já tem uma descrição escrita ou editada à mão. Ao aprovar, ela será trocada pelo texto desta revisão.",
      )
    )
      return;
    setSavingDraft(true);
    try {
      const propertyId = await ensureDraft();
      if (!propertyId) return;
      const state = ad.draftState ?? (await loadDraft({ data: { propertyId } }));
      const result = await finalize.mutateAsync({
        propertyId,
        values,
        review: {
          draftVersion: state.version,
          propertyRevision: state.propertyRevision,
          previewKey: ad.preview.key,
          text: ad.text,
          ...(ad.replacesExisting ? { replaceExisting: true } : {}),
        },
        reservationIds: destinos.flatMap((brand) =>
          reservationIds.current[brand] ? [reservationIds.current[brand]!] : [],
        ),
        agency:
          agency.enabled && canRegisterAgency
            ? {
                finalidade: agency.finalidade,
                providers: destinos.length ? destinos : [values.carteira],
                checklist: agency.checklist,
                descricao: agency.descricao,
              }
            : null,
        publishProviders: destinos,
      });
      committed.current = true;
      ad.setDraftState({ ...result.ad, draft: null, completed: result.completed });
      void qc.invalidateQueries({ queryKey: ["anuncio-cadastro", session?.id, propertyId] });

      if (result.agenciamentoId && agency.checklist.placaInstalada && agency.placaFile) {
        try {
          await placaPhoto.apply(result.agenciamentoId, { kind: "upload", file: agency.placaFile });
        } catch (err) {
          toast.warning(
            `Agenciamento registrado, mas a foto da placa não subiu (placa segue pendente): ${(err as Error)?.message ?? "erro"}`,
          );
        }
      }

      for (const message of result.messages) toast.warning(message);
      if (result.completed) {
        finished.current = true;
        if (result.steps.agency === "ok")
          toast.success("Agenciamento registrado e vinculado ao imóvel.");
        toast.success(
          publicar
            ? `Texto aprovado. Envio aceito em ${destinosLabel(destinos)}.`
            : "Imóvel cadastrado no catálogo.",
        );
        if (
          result.ad.approval.integration === "own" &&
          result.ad.approval.sends.some((send) => send.siteState !== "published")
        ) {
          toast.info(
            "A disponibilização no site depende da elegibilidade e das fotos. Confira o estado na ficha.",
          );
        }
      } else {
        toast.warning("Cadastro pendente. Confira o estado de cada destino na revisão.");
      }
      // Drive roda em segundo plano: nunca segura a saída da tela de cadastro.
      void drive.sync.mutateAsync().catch(() => {
        // a fila persistente retoma sozinha
      });

      if (result.completed)
        void navigate({ to: "/imoveis/$imovelId", params: { imovelId: propertyId } });
    } catch (err) {
      toast.error((err as Error)?.message ?? "Não foi possível salvar o imóvel.");
    } finally {
      setSavingDraft(false);
    }
  }

  const meusRascunhos = (pendentes.data ?? []).filter(
    (item) => item.isDraft && item.createdBy === session?.id,
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Link
          to="/imoveis"
          onClick={(event) => {
            if (!confirmLeave()) event.preventDefault();
          }}
          className="glass-panel inline-flex size-9 items-center justify-center rounded-full"
          aria-label="Voltar para o catálogo"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <div>
          <h1 className="text-lg font-bold">{resume ? "Concluir cadastro" : "Novo imóvel"}</h1>
          <p className="text-[12px] text-foreground/55">
            Cadastro completo, com destino de publicação Cordial e/ou Morar.
          </p>
        </div>
      </div>

      {!resume && !draftId && meusRascunhos.length > 0 ? (
        <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3 text-[13px]">
          <p className="font-semibold">
            Você tem {meusRascunhos.length} cadastro(s) não concluído(s).
          </p>
          <ul className="mt-1.5 space-y-1">
            {meusRascunhos.slice(0, 5).map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2">
                <span className="truncate text-foreground/70">
                  {item.tipo ?? "Imóvel"}
                  {item.bairro ? ` · ${item.bairro}` : ""} ·{" "}
                  {new Date(item.createdAt).toLocaleDateString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                  })}
                </span>
                <Link
                  to="/imoveis/novo"
                  search={{ rascunho: item.id }}
                  className="shrink-0 font-semibold text-primary hover:underline"
                >
                  Continuar cadastro
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <PropertyForm
        initial={initialValues}
        submitLabel={
          ad.retry
            ? "Retomar envio pendente"
            : publicar
              ? "Aprovar e encaminhar para publicação"
              : "Salvar no catálogo"
        }
        pending={create.isPending || finalize.isPending || savingDraft}
        adReview={{
          startAtReview: !!savedReview?.draft,
          ready: ad.canApprove,
          listingFields: ({ values, onHighlightsChange, goToStep }) => (
            <PropertyAdTextStep
              values={values}
              extras={ad.extras}
              onExtrasChange={ad.setExtras}
              onHighlightsChange={onHighlightsChange}
              goToStep={goToStep}
            />
          ),
          factualPreview: ad.factualPreview,
          onStepChange: setStep,
          onSaveDraft: handleSaveDraft,
        }}
        extraSteps={[
          {
            label: "Agenciamento",
            render: ({ values, goToStep }) => (
              <PropertyAgencyStep
                values={values}
                destinos={destinos.length ? destinos : [values.carteira]}
                state={agency}
                onChange={setAgency}
                onEditStep={goToStep}
                canRegister={canRegisterAgency}
                corretorNome={session?.nome ?? "Você"}
                fotosProntas={fotosProntas}
              />
            ),
          },
          {
            label: "Google Drive",
            render: ({ goToStep }) => (
              <PropertyDriveStep
                propertyId={draftId}
                onRequestSave={ensureDraft}
                onEditStep={goToStep}
              />
            ),
          },
          {
            label: "Revisar anúncio",
            render: ({ goToStep }) => (
              <PropertyAdReview
                ad={ad}
                goToStep={goToStep}
                pending={savingDraft || finalize.isPending}
              />
            ),
          },
        ]}
        destinos={destinos}
        onDestinosChange={setDestinos}
        propertyId={draftId}
        onRequestSave={ensureDraft}
        onValuesChange={(values) => {
          latestValues.current = values;
          setFormValues(values);
        }}
        onCodeReserved={(reservationId, provider) => {
          reservationIds.current = { ...reservationIds.current, [provider]: reservationId };
        }}
        bairros={facets.data?.bairros ?? []}
        onCancel={() => {
          if (!confirmLeave()) return;
          releaseCodesIfPending();
          navigate({ to: "/imoveis" });
        }}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
