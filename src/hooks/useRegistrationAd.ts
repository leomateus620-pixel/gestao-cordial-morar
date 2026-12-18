import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  generateRegistrationAd,
  getRegistrationAdPreview,
} from "@/lib/imoveis/registration-ad.functions";
import {
  adBody,
  adChanges,
  adFactsInput,
  adModelFacts,
  adReady,
  adReviewFacts,
  adWarnings,
  brandsMentioned,
  canonicalAd,
  emptyAdExtras,
  normalizeAdText,
  publicAdFacts,
  type AdDraftState,
  type AdExtras,
  type AdReviewFacts,
  type AdText,
} from "@/lib/imoveis/registration-ad";
import { normalizeDestinations, type OwnedDestination } from "@/lib/imoveis/destinations";
import type { PropertyWriteInput } from "@/types/property";

type Suggestion = Awaited<ReturnType<typeof generateRegistrationAd>>;
type Preview = Awaited<ReturnType<typeof getRegistrationAdPreview>>;

function previewFields(values: PropertyWriteInput) {
  return {
    ...adFactsInput(values),
    logradouro: values.logradouro,
    numero: values.numero,
    complemento: values.complemento,
    exibirEnderecoSite: values.exibirEnderecoSite,
  };
}

export function useRegistrationAd(
  values: PropertyWriteInput,
  destinations: OwnedDestination[],
  stage: number,
  reviewStep: number,
  initial: AdDraftState | undefined,
  /** Descrição gravada no imóvel quando a revisão foi aberta. */
  existingDescription?: string | null,
) {
  const generate = useServerFn(generateRegistrationAd);
  const fetchPreview = useServerFn(getRegistrationAdPreview);
  const [extras, setExtras] = useState<AdExtras>({
    ...emptyAdExtras,
    ...initial?.draft?.text.extras,
  });
  const existing = normalizeAdText(existingDescription ?? values.descricaoImovel);
  const approvedText = normalizeAdText(initial?.approval?.text);
  /** Há texto no imóvel que não saiu da última aprovação: foi escrito ou editado à mão. */
  const [protectedExisting] = useState(() => !!existing && existing !== approvedText);
  const [copy, setCopy] = useState<Omit<AdText, "extras"> | null>(() => {
    const draft = initial?.draft?.text;
    if (!existing) return draft ?? null;
    // O rascunho só vale quando ainda corresponde ao texto gravado no imóvel.
    const draftFacts = publicAdFacts(adFactsInput(values), { ...emptyAdExtras, ...draft?.extras });
    if (draft && canonicalAd(draft.body, draftFacts) === existing)
      return { body: draft.body, source: draft.source };
    return {
      body: existing,
      source: existing === approvedText && draft ? draft.source : "manual",
    };
  });
  const [basedOn, setBasedOn] = useState<AdReviewFacts | undefined>(
    initial?.draft?.basedOn ?? initial?.approval?.facts,
  );
  const [draftState, setDraftState] = useState(initial);
  const [generated, setGenerated] = useState<{ key: string; result: Suggestion }>();
  const [alternative, setAlternative] = useState<{ key: string; text: AdText }>();
  const [regenerating, setRegenerating] = useState(false);
  const [generationPending, setGenerationPending] = useState(false);
  const suggestions = useRef(new Map<string, Promise<Suggestion>>());
  const active = stage === reviewStep;
  const targets = normalizeDestinations(destinations);
  const publicFields = adFactsInput(values);
  const facts = publicAdFacts(publicFields, extras);
  const suggestionKey = JSON.stringify(adModelFacts(facts));
  const generatedHere = generated?.key === suggestionKey ? generated.result : null;
  const fingerprint = adReviewFacts(facts, values, targets);
  const factsKey = JSON.stringify(fingerprint);
  const readyForAi = adReady(facts) && targets.length > 0;

  // A abertura é pedida uma vez, ao chegar à revisão: antes disso os textos ainda mudam
  // a cada tecla e cada pedido conta no limite diário.
  const autoAi = readyForAi && !copy && !initial?.draft;
  useEffect(() => {
    if (!active || !autoAi) return;
    let current = true;
    const timer = window.setTimeout(() => {
      let request = suggestions.current.get(suggestionKey);
      if (!request) {
        // Keep only the last few versions typed in this wizard.
        if (suggestions.current.size >= 8)
          suggestions.current.delete(suggestions.current.keys().next().value!);
        request = generate({ data: { facts: publicFields, extras } }).catch(
          (): Suggestion => ({ status: "unavailable" }),
        );
        suggestions.current.set(suggestionKey, request);
      }
      setGenerationPending(true);
      void request.then((result) => {
        if (!current) return;
        setGenerated({ key: suggestionKey, result });
        setGenerationPending(false);
      });
    }, 300);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
    // The serialized model facts identify the exact gateway input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, autoAi, suggestionKey]);

  const suggestion = generatedHere?.status === "sol" ? generatedHere.suggestion : undefined;
  // Um modelo padrão ainda não salvo acompanha os campos corrigidos no cadastro.
  // O material editado, salvo ou aprovado continua no editor até ação explícita.
  const refreshStandard =
    copy?.source === "standard" &&
    !draftState?.draft &&
    !draftState?.approval &&
    adChanges(basedOn, fingerprint).some((field) => field !== "Destinos");
  const text: AdText = {
    ...(copy ?? { body: adBody(facts, suggestion), source: suggestion ? "sol" : "standard" }),
    ...(refreshStandard ? { body: adBody(facts), source: "standard" } : {}),
    extras,
  };
  // O texto é fixado ao entrar na revisão, depois que a abertura pedida chega.
  // Enquanto ela não chega, a tela mostra o texto alternativo.
  const awaitingAi = autoAi && !generatedHere;
  useEffect(() => {
    if (!active) return;
    if (!copy && !awaitingAi) setCopy({ body: text.body, source: text.source });
    if (!basedOn) setBasedOn(fingerprint);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, awaitingAi]);

  const requestText = JSON.stringify({ values: previewFields(values), targets, text });
  const [latestPreview, setLatestPreview] = useState<{ input: string; result: Preview }>();
  const [previewFailure, setPreviewFailure] = useState<string>();
  const [previewAttempt, retryPreview] = useState(0);
  useEffect(() => {
    if (!active || latestPreview?.input === requestText) return;
    let current = true;
    const timer = window.setTimeout(() => {
      void fetchPreview({ data: JSON.parse(requestText) })
        .then((result) => {
          if (current) {
            setLatestPreview({ input: requestText, result });
            setPreviewFailure(undefined);
          }
        })
        .catch(() => {
          if (current) setPreviewFailure(requestText);
        });
    }, 240);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [active, fetchPreview, latestPreview?.input, previewAttempt, requestText]);

  const preview = latestPreview?.input === requestText ? latestPreview.result : undefined;
  const currentAlternative = alternative?.key === factsKey ? alternative.text : undefined;
  const currentApproval = draftState?.approval;
  const changed = adChanges(currentApproval?.facts ?? basedOn, fingerprint);
  const approvalChanged = !!currentApproval && !!preview && currentApproval.key !== preview.key;
  const canApprove =
    !!preview &&
    !preview.channels.some((c) => !c.description || c.imobi?.fits === false) &&
    (!targets.length || !!text.body.trim());
  const retry =
    !!currentApproval &&
    currentApproval.key === preview?.key &&
    (currentApproval.sends.some((s) => !s.accepted) ||
      currentApproval.sends.length < currentApproval.targets.length ||
      !!currentApproval.pendingWithdrawals?.length);

  async function regenerate() {
    setRegenerating(true);
    try {
      const prefetched =
        text.source === "standard" ? suggestions.current.get(suggestionKey) : undefined;
      const first = prefetched ? await prefetched : null;
      const result =
        first?.status === "sol"
          ? first
          : !readyForAi
            ? ({ status: "incomplete" } as const)
            : await generate({ data: { facts: publicFields, extras } }).catch(
                (): Suggestion => ({ status: "unavailable" }),
              );
      setGenerated({ key: suggestionKey, result });
      setAlternative({
        key: factsKey,
        text: {
          extras,
          body: adBody(facts, result.status === "sol" ? result.suggestion : undefined),
          source: result.status === "sol" ? "sol" : "standard",
        },
      });
    } finally {
      setRegenerating(false);
    }
  }

  function useAlternative() {
    if (!currentAlternative) return;
    setCopy(currentAlternative);
    setBasedOn(fingerprint);
    setAlternative(undefined);
  }

  return {
    /** Aprovar troca uma descrição editada à mão por outro texto (mesma conta do servidor). */
    replacesExisting:
      protectedExisting && !!existing && !!preview && normalizeAdText(preview.canonical) !== existing,
    protectedExisting,
    /** Texto escrito à mão que cita só uma marca, com envio para as duas. */
    brandMismatch:
      text.source === "manual" && targets.length > 1
        ? brandsMentioned(text.body).length === 1
        : false,
    extras,
    setExtras,
    text,
    setBody: (body: string) => setCopy({ body, source: "manual" }),
    basedOn: basedOn ?? fingerprint,
    draftState,
    setDraftState,
    factualPreview: canonicalAd(adBody(facts), facts),
    preview,
    seenPreview: latestPreview?.result,
    previewFailed: previewFailure === requestText,
    retryPreview: () => retryPreview((n) => n + 1),
    warnings: adWarnings(facts),
    changed,
    approvalChanged,
    canApprove,
    retry,
    currentAlternative,
    regenerate,
    useAlternative,
    regenerating,
    dismissAlternative: () => setAlternative(undefined),
    aiStatus:
      generatedHere?.status ??
      ((generationPending || (active && awaitingAi)) && readyForAi ? "pending" : undefined),
  };
}
