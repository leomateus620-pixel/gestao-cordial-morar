import { z } from "zod";

export const INVALID_CALENDAR_DATE = "invalid_calendar_date";

const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i;
const BR = /^(\d{2})\/(\d{2})\/(\d{4})(?:[ T,]+\d{2}:\d{2}(?::\d{2})?)?$/;

function build(y: string, m: string, d: string): string | null {
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  if (month < 1 || month > 12 || day < 1) return null;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > last) return null;
  return `${y}-${m}-${d}`;
}

/**
 * Normaliza uma data de calendário para AAAA-MM-DD sem converter fuso
 * (usa o dia escrito). `undefined` = vazio/omisso; `null` = inválida.
 */
export function normalizeCalendarDate(value: unknown): string | undefined | null {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return undefined;
  const iso = ISO.exec(text);
  if (iso) return build(iso[1]!, iso[2]!, iso[3]!);
  const br = BR.exec(text);
  if (br) return build(br[3]!, br[2]!, br[1]!);
  return null;
}

function preprocess(value: unknown) {
  const normalized = normalizeCalendarDate(value);
  return normalized === null ? { [INVALID_CALENDAR_DATE]: value } : normalized;
}

const dateOut = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: INVALID_CALENDAR_DATE });

/** Data opcional: vazio vira omisso. */
export const optionalCalendarDateSchema = z.preprocess(
  preprocess,
  z.union([dateOut, z.undefined()], { message: INVALID_CALENDAR_DATE }),
).optional();

/** Data de rascunho: vazio continua "" (a obrigatoriedade é cobrada no checklist). */
export const calendarDateSchema = z.preprocess(
  (value) => preprocess(value) ?? "",
  z.union([dateOut, z.literal("")], { message: INVALID_CALENDAR_DATE }),
);

/** Para o servidor: normaliza ou lança mensagem em português. */
export function requireCalendarDate(value: unknown, label: string): string {
  const normalized = normalizeCalendarDate(value);
  if (!normalized) throw new Error(`${label} inválida. Use o formato dia/mês/ano.`);
  return normalized;
}
