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
  canonicalAd,
  emptyAdExtras,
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
) {
  const generate = useServerFn(generateRegistrationAd);
  const fetchPreview = useServerFn(getRegistrationAdPreview);
  const [extras, setExtras] = useState<AdExtras>(initial?.draft?.text.extras ?? emptyAdExtras);
  const [copy, setCopy] = useState<Omit<AdText, "extras"> | null>(
    () =>
      initial?.draft?.text ??
      (values.descricaoImovel ? { body: values.descricaoImovel, source: "manual" } : null),
  );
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

  useEffect(() => {
    if (stage < 3 || !readyForAi || copy?.source === "manual" || initial?.draft) return;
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
    }, 1_650);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
    // The serialized model facts identify the exact gateway input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage >= 3, readyForAi, suggestionKey, copy?.source === "manual", initial?.draft]);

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
  // Freeze the text on entry. Arriving suggestions affect the alternative only.
  useEffect(() => {
    if (!active) return;
    if (!copy) setCopy({ body: text.body, source: text.source });
    if (!basedOn) setBasedOn(fingerprint);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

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
    aiStatus: generatedHere?.status ?? (generationPending && readyForAi ? "pending" : undefined),
  };
}
