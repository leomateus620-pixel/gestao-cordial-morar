/** CG-11 — pure rules and messages for deleting a rental folder (contract). */
export type DeletionBlock = "boleto" | "nfse" | "nota_fiscal" | "repasse" | "vistoria_registrada";

export type RentalDeletionImpact = {
  found: boolean;
  allowed: boolean;
  isAdmin: boolean;
  blocks: DeletionBlock[];
  documents: number;
  emissions: number;
  openInspections: number;
  signedInspections: number;
};

const KNOWN_BLOCKS: DeletionBlock[] = ["boleto", "nfse", "nota_fiscal", "repasse", "vistoria_registrada"];

export const DELETE_FORBIDDEN = "Você não tem permissão para excluir esta pasta.";
export const DELETE_NOT_FOUND = "Esta pasta não foi encontrada ou você não tem permissão.";
export const DELETE_CONFIRM_SIGNED =
  "Esta pasta tem vistoria concluída com termo registrado. Confirme a exclusão reforçada para continuar.";
const DELETE_GENERIC = "Não foi possível excluir a pasta agora. Nada foi removido; tente novamente.";
const USE_CLOSE = "Utilize Encerrar contrato.";

const BLOCK_TEXT: Record<DeletionBlock, string> = {
  boleto: "Esta pasta possui boleto registrado, que é histórico permanente.",
  nfse: "Este contrato possui histórico fiscal (NFS-e) e deve ser preservado.",
  nota_fiscal: "Esta pasta possui o PDF de uma nota fiscal, que é registro fiscal.",
  repasse: "Esta pasta possui repasse ao proprietário registrado.",
  vistoria_registrada:
    "Esta pasta tem vistoria concluída com termo registrado; só a administração pode excluí-la.",
};

export function parseDeletionImpact(raw: unknown): RentalDeletionImpact {
  const r = (raw ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
  const blocks = Array.isArray(r["blocks"])
    ? (r["blocks"] as unknown[]).filter((b): b is DeletionBlock => KNOWN_BLOCKS.includes(b as DeletionBlock))
    : [];
  return {
    found: r["found"] === true,
    allowed: r["allowed"] === true,
    isAdmin: r["is_admin"] === true,
    blocks,
    documents: num(r["documents"]),
    emissions: num(r["emissions"]),
    openInspections: num(r["open_inspections"]),
    signedInspections: num(r["signed_inspections"]),
  };
}

/** Reasons shown in the dialog. Empty = deletion can proceed. */
export function deletionBlockReasons(impact: RentalDeletionImpact): string[] {
  if (!impact.found) return [DELETE_NOT_FOUND];
  if (!impact.allowed) return [DELETE_FORBIDDEN];
  return impact.blocks.map((b) => `${BLOCK_TEXT[b]} ${USE_CLOSE}`);
}

export function needsReinforcedConfirmation(impact: RentalDeletionImpact) {
  return impact.isAdmin && impact.signedInspections > 0;
}

/** Translates any database/server error into Portuguese without technical text. */
export function translateDeletionError(error: unknown): string {
  const e = (error ?? {}) as { code?: unknown; message?: unknown };
  const code = typeof e.code === "string" ? e.code : "";
  const message = typeof e.message === "string" ? e.message : typeof error === "string" ? error : "";
  const blocked = /rental_delete:blocked:([a-z_,]+)/.exec(message);
  if (blocked) {
    const reasons = blocked[1]!
      .split(",")
      .filter((b): b is DeletionBlock => KNOWN_BLOCKS.includes(b as DeletionBlock))
      .map((b) => BLOCK_TEXT[b]);
    return `${reasons.join(" ")} ${USE_CLOSE}`.trim();
  }
  if (message.includes("rental_delete:forbidden") || code === "42501") return DELETE_FORBIDDEN;
  if (message.includes("rental_delete:not_found") || code === "P0002") return DELETE_NOT_FOUND;
  if (message.includes("rental_delete:confirm_signed")) return DELETE_CONFIRM_SIGNED;
  if (code === "23503" || /boletos are permanent|NFS-e é registro fiscal/i.test(message))
    return `Esta pasta tem registros vinculados que precisam ser preservados. ${USE_CLOSE}`;
  return DELETE_GENERIC;
}

/** Plain Portuguese message for any footer action failure. */
export function friendlyActionError(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (!message || /fetch|network|Failed to|ECONN|timeout/i.test(message)) return fallback;
  if (/[{}[\]]|\b(violates|constraint|relation|column|PGRST|SQLSTATE)\b/i.test(message)) return fallback;
  return message;
}
