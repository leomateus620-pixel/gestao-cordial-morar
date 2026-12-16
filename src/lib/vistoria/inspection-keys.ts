import { z } from "zod";

export const MAX_KEY_DESCRIPTION = 4000;
export const MAX_KEYS = 30;
export const MAX_KEY_QUANTITY = 99;

export const keysSchema = z
  .array(
    z.object({
      descricao: z.string().trim().min(1).max(MAX_KEY_DESCRIPTION),
      quantidade: z.number().int().min(0).max(MAX_KEY_QUANTITY),
    }),
  )
  .max(MAX_KEYS);

export type InspectionKey = z.infer<typeof keysSchema>[number];

function keyProblem(issue: z.core.$ZodIssue) {
  const index = issue.path.find((part) => typeof part === "number");
  const field = issue.path.at(-1);
  if (index === undefined) {
    return { index, field, message: `Em Chaves e controles, inclua até ${MAX_KEYS} itens.` };
  }
  const prefix = `Chaves e controles, item ${index + 1}`;
  const message =
    field === "quantidade"
      ? `${prefix} — informe uma quantidade inteira de 0 a ${MAX_KEY_QUANTITY}.`
      : issue.code === "too_big"
        ? `${prefix} — reduza a descrição para até ${MAX_KEY_DESCRIPTION} caracteres.`
        : `${prefix} — preencha a descrição ou remova o item.`;
  return { index, field, message };
}

export function inspectionKeyProblem(keys: unknown) {
  const result = keysSchema.safeParse(keys);
  return result.success ? null : keyProblem(result.error.issues[0]);
}

// Tanto na criação quanto em patch.keys, não devolva o JSON do validador à tela.
export function parseInspectionInput<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issue = result.error.issues.find((e) => e.path.includes("keys"));
  if (issue) throw new Error(keyProblem(issue).message);
  throw result.error;
}
