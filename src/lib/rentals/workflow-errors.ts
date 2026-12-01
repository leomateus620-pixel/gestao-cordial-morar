export type WorkflowAction = "conferir" | "anexar" | "gerar" | "salvar";

const FALLBACK: Record<WorkflowAction, string> = {
  conferir: "Não foi possível conferir o contrato.",
  anexar: "Não foi possível anexar o contrato.",
  gerar: "Não foi possível gerar o contrato.",
  salvar: "Não foi possível salvar o rascunho.",
};

/** Mensagens técnicas (banco, rede, JS) que nunca devem aparecer para o usuário. */
const TECHNICAL =
  /populate_composite|scalar|violates|constraint|null value in column|not-null|syntax error|relation .* does not exist|function .* does not exist|permission denied|duplicate key|invalid input|jsonb|uuid|PGRST|SQLSTATE|Failed to fetch|NetworkError|fetch failed|Load failed|timeout|undefined|TypeError|Unexpected token|\b[0-9A-Z]{5}\b:/i;

const FIELD_LABEL: Record<string, string> = {
  signedOn: "Data prevista para assinatura inválida. Corrija na aba Contrato.",
  dataInicio: "Data de início inválida. Corrija na aba Dados da locação.",
  dataFim: "Data de fim inválida. Corrija na aba Dados da locação.",
};

type Issue = { path?: unknown[] };

function validationIssues(cause: unknown): Issue[] | null {
  if (cause && typeof cause === "object" && Array.isArray((cause as { issues?: unknown }).issues))
    return (cause as { issues: Issue[] }).issues;
  const raw = cause instanceof Error ? cause.message : typeof cause === "string" ? cause : "";
  const text = raw.trim();
  if (!text.startsWith("[")) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (Array.isArray(parsed) && parsed.every((i) => i && typeof i === "object" && "path" in i))
      return parsed as Issue[];
  } catch {
    return null;
  }
  return null;
}

/** Traduz erro de validação (Zod) para mensagem com campo e aba; null se não for. */
export function friendlyValidationError(cause: unknown): string | null {
  const issues = validationIssues(cause);
  if (!issues) return null;
  for (const issue of issues) {
    const path = Array.isArray(issue.path) ? issue.path : [];
    for (let i = path.length - 1; i >= 0; i--) {
      const label = FIELD_LABEL[String(path[i])];
      if (label) return label;
    }
  }
  return "Não foi possível salvar: confira os campos preenchidos nas abas do aluguel.";
}

export function friendlyWorkflowError(cause: unknown, action: WorkflowAction): string {
  const validation = friendlyValidationError(cause);
  if (validation) return validation;
  const raw = cause instanceof Error ? cause.message : typeof cause === "string" ? cause : "";
  const message = raw.trim();
  const ownPortuguese =
    message.length > 0 &&
    message.length <= 160 &&
    /[ãçéêíóõúâ]|\b(não|Informe|Salve|Gere|Confirme|Rascunho|Aluguel|Imóvel|Fiador|Locatário|Arquivo|Documento|contrato)\b/i.test(
      message,
    ) &&
    !TECHNICAL.test(message);
  if (ownPortuguese) return message;
  if (message && typeof console !== "undefined") console.error(`[aluguel:${action}]`, cause);
  return `${FALLBACK[action]} Tente novamente; se persistir, avise o suporte.`;
}
