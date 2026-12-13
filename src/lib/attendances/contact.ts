import { z } from "zod";
import type { Atendimento, AtendimentoCreateInput } from "@/types/atendimento";

export const identitySchema = z.object({
  clienteId: z.uuid().optional(),
  clienteNome: z.string().trim().max(240),
  telefone: z.string().trim().max(40),
  email: z.string().trim().max(254).optional(),
  corretorId: z.union([z.uuid(), z.literal("a_definir")]).optional(),
  imobiliaria: z.enum(["cordial", "morar", "ambas"]),
  finalidade: z.enum(["compra", "aluguel", "ambos"]),
});
export type ContactIdentity = z.infer<typeof identitySchema>;
export function contactHint(input: ContactIdentity) {
  const fields = identitySchema.parse(input);
  return {
    cliente_id: fields.clienteId ?? null,
    cliente_nome: fields.clienteNome,
    telefone: fields.telefone,
    email: fields.email || null,
    corretor_id: fields.corretorId === "a_definir" ? null : (fields.corretorId ?? null),
    imobiliaria: fields.imobiliaria,
    finalidade: fields.finalidade,
  };
}
export const contactCandidate = z.object({
  id: z.uuid(),
  name: z.string(),
  brokerId: z.string().nullable(),
  broker: z.string().nullable(),
  stage: z.string(),
  purpose: z.string(),
  status: z.string(),
  closed: z.boolean(),
  sameBroker: z.boolean(),
  conflict: z.boolean(),
  legacy: z.boolean(),
  canRegister: z.boolean(),
  linkedCount: z.number().int(),
  hasPrimary: z.boolean(),
  lastContact: z.string().nullable(),
  canStart: z.boolean(),
  canDistinguish: z.boolean(),
});
export type ContactCandidate = z.infer<typeof contactCandidate>;
const outcomeSchema = z.object({
  kind: z.enum(["match", "none", "closed", "broker", "identity", "review", "unavailable"]),
  token: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  candidates: z.array(contactCandidate),
  clients: z.array(z.object({ id: z.uuid(), name: z.string() })),
});
export type ContactResolution = z.infer<typeof outcomeSchema>;
export function parseResolution(value: unknown): ContactResolution {
  const parsed = outcomeSchema.safeParse(value);
  if (!parsed.success || (parsed.data.kind !== "unavailable" && !parsed.data.token))
    throw new Error("Não foi possível conferir os contatos. Tente novamente.");
  return parsed.data;
}
export const submissionSchema = z
  .object({
    requestId: z.uuid(),
    token: z.string().regex(/^[a-f0-9]{64}$/),
    intent: z.enum(["create", "register", "new_deal", "distinct"]),
    attendanceId: z.uuid().optional(),
    confirmed: z.boolean().optional(),
    reason: z.string().trim().max(240).optional(),
    primaryId: z.uuid().optional(),
    contactedAt: z.iso.datetime({ offset: true }).optional(),
    channel: z
      .enum([
        "whatsapp",
        "ligacao",
        "email",
        "instagram",
        "indicacao",
        "site",
        "portal",
        "presencial",
        "porta_fria",
        "patrocinio",
        "outro",
      ])
      .optional(),
    summary: z.string().trim().max(3000).optional(),
    requests: z.string().trim().max(2000).optional(),
  })
  .strict();
export type ContactSubmission = z.infer<typeof submissionSchema>;
export type IntakeCommand = { input: AtendimentoCreateInput; submission: ContactSubmission };
const review = z.object({
  kind: z.literal("needs_review"),
  reason: z.enum(["request", "identity", "changed", "time", "property"]),
  propertyId: z.uuid().optional(),
});
export type ContactReview = z.infer<typeof review>;
const success = z.object({
  id: z.uuid(),
  eventId: z.uuid().nullable(),
  replayed: z.boolean(),
  historicalOnly: z.number().int(),
});
export const receiptSchema = z.discriminatedUnion("kind", [
  review,
  success.extend({ kind: z.literal("created") }),
  success.extend({ kind: z.literal("contact_registered"), eventId: z.uuid() }),
]);
export type IntakeResult = z.infer<typeof receiptSchema> & { atendimento?: Atendimento };
export type ContactFormSubmit = (
  input: AtendimentoCreateInput,
  submission?: ContactSubmission,
) => Promise<void | ContactReview> | void;

const format = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});
export const contactWhen = (date: string) => format.format(new Date(date));
export const localContactInput = (date: Date) => {
  const [day, month, year, hour, minute] = format.format(date).match(/\d+/g)!;
  return `${year}-${month}-${day}T${hour}:${minute}`;
};
export function contactIso(input: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(input)) return;
  // A local wall time is in Brasília even when the device is abroad.
  const value = new Date(input + "-03:00");
  if (!Number.isFinite(value.getTime())) return;
  if (localContactInput(value) === input) return value.toISOString();
  const summer = new Date(input + "-02:00");
  if (localContactInput(summer) === input) return summer.toISOString();
}
export const contactEventSchema = z.object({
  contactedAt: z.string(),
  channel: submissionSchema.shape.channel.unwrap(),
  summary: z.string(),
  requests: z.string().nullable(),
  properties: z.array(
    z.object({
      id: z.uuid(),
      code: z.string().nullable(),
      brand: z.string(),
      title: z.string().nullable(),
    }),
  ),
  historicalOnly: z.number().int(),
});
export function contactAttempt(previous: { key: string; id: string } | null, fields: unknown) {
  const key = JSON.stringify(fields);
  return previous?.key === key ? previous : { key, id: crypto.randomUUID() };
}
