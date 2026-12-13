import {
  availableMetaPlacements,
  metaAdDraftPayloadSchema,
  type MetaAdDraftInput,
} from "@/lib/ads/drafts.model";
import { amountMicros, type GoogleDraftInput } from "@/lib/ads/google-drafts.model";
import { accountDateTimeInput } from "./draft-input";

const real = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const amountLabel = (cents: number) => real.format(cents / 100);
export function usableZone(zone?: string | null) {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat("pt-BR", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}
export function estimateBudget(budget: MetaAdDraftInput["budget"], timeZone: string) {
  const cents = Number(budget?.amountMinor);
  if (!budget || !Number.isSafeInteger(cents) || cents <= 0) return null;
  const amount = amountLabel(cents);
  if (budget.kind === "lifetime")
    return {
      value: amount,
      label: "Orçamento total",
      calculation: "Valor definido para o período inteiro.",
    };
  if (!budget.endTime)
    return {
      value: amount,
      label: "Por dia · contínuo",
      calculation: "Sem data de término. O total depende da duração.",
    };
  if (
    !budget.startTime ||
    !(Date.parse(budget.endTime) > Date.parse(budget.startTime)) ||
    !usableZone(timeZone)
  )
    return null;
  // Count civil dates in the account zone. Exactly midnight ends the previous day.
  const first = accountDateTimeInput(budget.startTime, timeZone).slice(0, 10);
  const last = accountDateTimeInput(
    new Date(Date.parse(budget.endTime) - 1).toISOString(),
    timeZone,
  ).slice(0, 10);
  const days = 1 + (Date.parse(last) - Date.parse(first)) / 86_400_000;
  return {
    value: amountLabel(days * cents),
    label: "Gasto estimado",
    calculation: `${amount} × ${days} ${days === 1 ? "dia" : "dias"} de calendário, incluindo dias parciais. O gasto real pode variar.`,
  };
}
export function placementsFor(p: MetaAdDraftInput) {
  return (
    p.placements ?? [
      availableMetaPlacements(p.destination ?? "website", p.publication?.platform)[0],
    ]
  );
}
export function resetMetaIdentity(p: MetaAdDraftInput): MetaAdDraftInput {
  return {
    name: p.name,
    country: "BR",
    destination: "website",
    budget: p.budget,
    creative: {
      title: p.creative?.title,
      message: p.creative?.message,
      callToAction: p.creative?.callToAction ?? "LEARN_MORE",
    },
  };
}
export function metaStep(path: string) {
  if (path.startsWith("creative") || path.startsWith("publication")) return 3;
  if (path.startsWith("budget")) return 2;
  if (
    [
      "destination",
      "websiteUrl",
      "formId",
      "housingConfirmed",
      "regions",
      "placements",
      "country",
    ].includes(path)
  )
    return 1;
  return 0;
}
const fieldMessages: Record<string, string> = {
  name: "Dê um nome de 3 a 150 caracteres à campanha.",
  destination: "Defina um destino.",
  pageId: "Confirme a Página da conta.",
  country: "Confirme o país.",
  websiteUrl: "Informe um endereço HTTPS sem credenciais.",
  formId: "Escolha um formulário autorizado.",
  regions: "Escolha pelo menos uma região ou Brasil inteiro.",
  placements: "Revise os posicionamentos disponíveis.",
  housingConfirmed: "Confirme a categoria Habitação.",
  budget: "Defina o orçamento e o calendário.",
  "budget.amountMinor": "Informe um valor positivo em reais com até duas casas decimais.",
  "budget.kind": "Escolha o tipo de orçamento.",
  "budget.startTime": "Defina o início da campanha.",
  "budget.endTime": "Informe um término posterior ao início.",
  publication: "Escolha uma publicação autorizada.",
  creative: "Monte o criativo.",
  "creative.imageHash": "Selecione uma imagem da conta.",
  "creative.title": "Escreva o título do anúncio.",
  "creative.message": "Escreva o texto do anúncio.",
};
export type StudioIssue = { path: string; step: number; message: string };
/** Zod skips superRefine for incomplete inputs. Surface all actionable fields together. */
export function metaIssues(p: MetaAdDraftInput, now?: number): StudioIssue[] {
  const errors = new Map<string, string>();
  const add = (path: string, message = fieldMessages[path] ?? "Revise este campo.") =>
    errors.set(path, message);
  const { creative, budget } = p;
  const parsed = metaAdDraftPayloadSchema.safeParse(p);
  if (!parsed.success)
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".");
      add(path in fieldMessages ? path : String(issue.path[0]));
    }
  if (["website", "lead_form"].includes(p.destination ?? "website") && !p.websiteUrl)
    add("websiteUrl");
  if (p.destination === "lead_form" && !p.formId) add("formId");
  if (p.regions?.length === 0) add("regions");
  if (
    p.placements?.some(
      (key) =>
        !availableMetaPlacements(p.destination ?? "website", p.publication?.platform).includes(key),
    )
  )
    add("placements");
  if (!budget) {
    errors.delete("budget");
    add("budget.amountMinor");
    add("budget.startTime");
  }
  if (budget?.kind === "lifetime" && !budget.endTime)
    add("budget.endTime", "O orçamento total precisa de uma data de término.");
  if (
    budget?.startTime &&
    budget.endTime &&
    Date.parse(budget.endTime) <= Date.parse(budget.startTime)
  )
    add("budget.endTime");
  if (budget?.startTime && now && Date.parse(budget.startTime) < now)
    add("budget.startTime", "Escolha uma data de início futura no fuso da conta.");
  if (p.destination === "post_engagement") {
    if (!p.publication) add("publication");
  } else {
    if (p.publication) add("publication");
    if (!creative?.imageHash) add("creative.imageHash");
    if (!creative?.title?.trim()) add("creative.title");
    if (!creative?.message?.trim()) add("creative.message");
  }
  return [...errors]
    .map(([path, message]) => ({ path, step: metaStep(path), message }))
    .sort((a, b) => a.step - b.step);
}
export function formatDraftDate(date: string) {
  return Number.isFinite(Date.parse(date))
    ? new Intl.DateTimeFormat("pt-BR", {
        timeZone: "America/Sao_Paulo",
        dateStyle: "short",
        timeStyle: "short",
      }).format(new Date(date))
    : "";
}

export function googleEstimate(draft: GoogleDraftInput) {
  const micros = amountMicros(draft.dailyBudget);
  if (!micros) return null;
  const cents = Number(BigInt(micros) / 10_000n);
  if (!draft.endDate)
    return {
      value: amountLabel(cents),
      label: "Orçamento médio diário",
      calculation: "Campanha contínua. O gasto diário pode variar.",
    };
  const [first, last] = [draft.startDate, draft.endDate].map((d) => Date.parse(d));
  if (!Number.isFinite(last - first) || last < first) return null;
  const days = 1 + (last - first) / 86_400_000;
  return {
    value: amountLabel(cents * days),
    label: "Gasto estimado",
    calculation: `${amountLabel(cents)} × ${days} ${days === 1 ? "dia" : "dias"}, incluindo a data final. O gasto real pode variar.`,
  };
}
