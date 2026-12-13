import { useEffect, useRef, useState } from "react";
import { findExistingAttendanceByContact } from "@/lib/attendances/attendances.functions";
import {
  contactAttempt,
  contactIso,
  localContactInput,
  type ContactIdentity,
  type ContactResolution,
  type ContactReview,
  type ContactSubmission,
} from "@/lib/attendances/contact";
import type { AtendimentoCreateInput } from "@/types/atendimento";

type Selection = { id: string; intent: "register" | "new_deal" | "distinct"; token: string };
type Lookup = { key: string; data?: ContactResolution; failed?: boolean };
type ContactFields = ContactIdentity & { clienteId: string; email: string };
const message = {
  changed: "Os dados mudaram desde a consulta. Confira novamente a identidade e o responsável.",
  request: "O conteúdo mudou. Confira o contato antes de registrar uma nova operação.",
  identity: "Confira a identidade do cliente e escolha um atendimento compatível.",
  time: "A data do contato deve ser posterior à entrada no atendimento.",
  property: "Um imóvel não está mais disponível neste recorte. Confira a seleção antes de salvar.",
};

export function useContactDecision(active: boolean, form: ContactFields, userId?: string) {
  const [lookup, setLookup] = useState<Lookup>();
  const [revision, reload] = useState(0);
  const [choice, choose] = useState<Selection>();
  const [reason, setReason] = useState("");
  const [at, setAt] = useState("");
  const [primaryId, setPrimaryId] = useState("");
  const [issue, setIssue] = useState("");
  const [recheck, setRecheck] = useState(false);
  const attempt = useRef<{ key: string; id: string } | null>(null);

  const { clienteId, clienteNome, telefone, email, imobiliaria, finalidade, corretorId } = form;
  const identity = {
    clienteId: clienteId || undefined,
    clienteNome: clienteNome.trim(),
    telefone,
    email: email.trim() || undefined,
    imobiliaria,
    finalidade,
    corretorId,
  };
  // A result is usable only for this exact input, including the DDD, brand, purpose and broker.
  // Nothing from an unfinished look-up or a previous user is persisted in a shared cache.
  const ready =
    !!clienteId ||
    telefone.replace(/\D/g, "").length >= 10 ||
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const key = active && ready ? JSON.stringify([userId, revision, identity]) : "";
  useEffect(() => {
    if (!active) return;
    setAt(localContactInput(new Date()));
    setIssue("");
    setRecheck(false);
    attempt.current = null;
    return () => {
      setLookup(undefined);
      choose(undefined);
      setReason("");
      setPrimaryId("");
    };
  }, [active, userId]);
  useEffect(() => {
    choose(undefined);
    setReason("");
    setPrimaryId("");
    if (!key) {
      setLookup(undefined);
      return;
    }
    const [, , data] = JSON.parse(key) as [unknown, number, ContactIdentity];
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await findExistingAttendanceByContact({ data, signal: controller.signal });
        if (!controller.signal.aborted) setLookup({ key, data: result });
      } catch {
        if (!controller.signal.aborted) setLookup({ key, failed: true });
      }
    }, 320);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key]);
  const current = key && key === lookup?.key ? lookup : undefined;
  const match = current?.data;
  const selected = choice && choice.token === match?.token ? choice : undefined;
  const chosen =
    match?.kind === "match"
      ? match.candidates[0]
      : match?.candidates.find((m) => m.id === selected?.id);
  const intent =
    match?.kind === "none" ? "create" : match?.kind === "match" ? "register" : selected?.intent;
  const register = intent === "register";
  const needsConfirmation = recheck && intent === "create";
  const disabled = needsConfirmation || (!!key && (!intent || !match?.token));
  const retry = () => reload((n) => n + 1);
  function select(id: string, intent: Selection["intent"]) {
    if (!match?.token) return;
    setReason("");
    setPrimaryId("");
    setIssue("");
    setRecheck(false);
    choose({ id, intent, token: match.token });
  }
  function problem(text: string, field = "decision") {
    setIssue(text);
    requestAnimationFrame(() => {
      const element = document.querySelector<HTMLElement>('[data-contact-field="' + field + '"]');
      element?.focus({ preventScroll: true });
      element?.scrollIntoView({ block: "center", behavior: "instant" });
    });
  }
  function submission(input: AtendimentoCreateInput): ContactSubmission | undefined {
    if (!intent || !match?.token) {
      problem("Confira o contato antes de salvar.");
      return;
    }
    const particular = intent === "new_deal" || intent === "distinct";
    if (particular && reason.trim().length < 5) {
      problem("Informe uma justificativa com pelo menos cinco caracteres.", "reason");
      return;
    }
    const contactedAt = contactIso(at);
    if (register && (!contactedAt || Date.parse(contactedAt) > Date.now() + 300000)) {
      problem("Informe uma data e hora válidas em Brasília.", "at");
      return;
    }
    const summary = [input.historicoInicial, input.observacoes].filter(Boolean).join("\n").trim();
    if (register && (!summary || summary.length > 3000)) {
      problem("Descreva o novo contato em até 3.000 caracteres.", "summary");
      return;
    }
    if (register && (input.interesseDescricao?.length ?? 0) > 2000) {
      problem("Resuma as solicitações em até 2.000 caracteres.", "requests");
      return;
    }
    const draft = {
      intent,
      attendanceId: chosen?.id,
      confirmed: !!selected,
      reason: particular ? reason.trim() : undefined,
      ...(register
        ? {
            channel: input.origem,
            contactedAt,
            summary,
            requests: input.interesseDescricao,
            primaryId: primaryId || undefined,
          }
        : {}),
    } as const;
    attempt.current = contactAttempt(attempt.current, { input, draft });
    setIssue("");
    return { ...draft, requestId: attempt.current.id, token: match.token };
  }
  function review(response: ContactReview, property?: string) {
    problem(
      message[response.reason] + (property ? " • " + property : ""),
      response.reason === "time" ? "at" : "decision",
    );
    if (response.reason !== "time" && response.reason !== "property") {
      if (response.reason === "request") attempt.current = null;
      setRecheck(true);
      retry();
    }
  }
  return {
    match,
    selected,
    chosen,
    register,
    waiting: !!key && !current,
    failed: current?.failed,
    disabled,
    intent,
    select,
    issue,
    retry,
    submission,
    review,
    needsConfirmation,
    confirmChange: () => {
      setIssue("");
      setRecheck(false);
    },
    at,
    setAt,
    reason,
    setReason,
    primaryId,
    setPrimaryId,
  };
}
export type ContactDecision = ReturnType<typeof useContactDecision>;
