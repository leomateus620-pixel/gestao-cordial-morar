import { dateOnlyKey } from "@/lib/dates";
import {
  RENTAL_BONUS_LISTINGS,
  SALES_BONUS_LISTINGS,
  SALES_BONUS_SIGNS,
  isCountableAgenciamento,
} from "@/lib/agenciamentos/track";
import type {
  Agenciamento,
  AgenciamentoBonus,
  AgenciamentoBonusCandidate,
  AgenciamentoBonusItem,
  AgenciamentoFinalidade,
} from "@/types/agenciamento";

type Codes = { codigoCordial?: string; codigoMorar?: string };

/** "C 1395 · M 3394", só o código que existir; sem nenhum, "Sem código". */
export function bonusItemCodeLabel(item: Codes) {
  const parts: string[] = [];
  const cordial = item.codigoCordial?.trim();
  const morar = item.codigoMorar?.trim();
  if (cordial) parts.push(`C ${cordial}`);
  if (morar) parts.push(`M ${morar}`);
  return parts.length > 0 ? parts.join(" · ") : "Sem código";
}

export type BonusItemTone = "valido" | "aguardando" | "invalido";

/** Verde = conta; âmbar = conta, mas aguarda validação do admin; vermelho = não conta. */
export function bonusItemTone(item: Pick<AgenciamentoBonusItem, "conta" | "validado">): BonusItemTone {
  if (!item.conta) return "invalido";
  return item.validado ? "valido" : "aguardando";
}

export function bonusItemStatusText(
  item: Pick<AgenciamentoBonusItem, "conta" | "validado" | "motivos">,
) {
  if (!item.conta) {
    return item.motivos.length > 0
      ? `Não conta: ${item.motivos.join(", ")}`
      : "Não conta para a bonificação";
  }
  return item.validado ? "Válido e validado pelo administrador" : "Válido, aguardando validação do administrador";
}

export function bonusTarget(categoria: AgenciamentoFinalidade) {
  return categoria === "venda" ? SALES_BONUS_LISTINGS : RENTAL_BONUS_LISTINGS;
}

export type BonusCompleteness = {
  meta: number;
  validos: number;
  placas: number;
  faltam: number;
  placasFaltam: number;
  incompleta: boolean;
};

/** Venda: 8 válidos e 4 com placa; Aluguel: 10 válidos. */
export function summarizeBonusItems(
  items: Array<Pick<AgenciamentoBonusItem, "conta" | "placaInstalada">>,
  categoria: AgenciamentoFinalidade,
): BonusCompleteness {
  const meta = bonusTarget(categoria);
  const valid = items.filter((item) => item.conta);
  const validos = valid.length;
  const placas = valid.filter((item) => item.placaInstalada).length;
  const faltam = Math.max(meta - validos, 0);
  const placasFaltam = categoria === "venda" ? Math.max(SALES_BONUS_SIGNS - placas, 0) : 0;
  return { meta, validos, placas, faltam, placasFaltam, incompleta: faltam > 0 || placasFaltam > 0 };
}

/** "7/8 válidos · falta 1" (e "· falta 1 placa" na Venda). */
export function describeBonusCompleteness(summary: BonusCompleteness) {
  const parts = [`${summary.validos}/${summary.meta} válidos`];
  if (summary.faltam > 0) parts.push(summary.faltam === 1 ? "falta 1" : `faltam ${summary.faltam}`);
  if (summary.placasFaltam > 0) {
    parts.push(
      summary.placasFaltam === 1 ? "falta 1 placa" : `faltam ${summary.placasFaltam} placas`,
    );
  }
  return parts.join(" · ");
}

export function getBonusCompleteness(bonus: AgenciamentoBonus): BonusCompleteness | null {
  if (!bonus.detalhe) return null;
  return summarizeBonusItems(bonus.detalhe.itens, bonus.categoria);
}

export function isBonusIncomplete(bonus: AgenciamentoBonus) {
  return bonus.status !== "cancelada" && Boolean(bonus.detalhe?.incompleta);
}

type SwapScope = {
  corretorId: string;
  categoria: AgenciamentoFinalidade;
  /** Primeiro dia do mês da bonificação de Venda (AAAA-MM-DD). */
  periodoRef?: string;
  /** Agenciamentos que já estão em alguma bonificação ativa. */
  linkedIds: ReadonlySet<string>;
  isAdmin: boolean;
};

/** Mesma regra de public.agenciamento_bonus_swap_item: mesmo corretor, finalidade, ciclo, livre e válido. */
export function isEligibleSwapCandidate(item: Agenciamento, scope: SwapScope) {
  if (item.corretorId !== scope.corretorId) return false;
  if (item.finalidade !== scope.categoria) return false;
  if (!isCountableAgenciamento(item)) return false;
  if (scope.linkedIds.has(item.id)) return false;
  if (scope.categoria === "venda" && !scope.isAdmin) {
    const month = dateOnlyKey(item.dataAgenciamento)?.slice(0, 7);
    if (!month || month !== scope.periodoRef?.slice(0, 7)) return false;
  }
  return true;
}

export type SwapPreview = BonusCompleteness & {
  /** A troca reduziria as placas da Venda para menos de 4. */
  bloqueadaPorPlaca: boolean;
};

/** Estado da bonificação depois de trocar `removed` por `included`. */
export function previewBonusSwap(
  items: AgenciamentoBonusItem[],
  categoria: AgenciamentoFinalidade,
  removedItemId: string,
  included: Pick<AgenciamentoBonusCandidate, "placaInstalada">,
): SwapPreview {
  const before = summarizeBonusItems(items, categoria);
  const after = summarizeBonusItems(
    [
      ...items.filter((item) => item.itemId !== removedItemId),
      { conta: true, placaInstalada: included.placaInstalada },
    ],
    categoria,
  );
  const bloqueadaPorPlaca =
    categoria === "venda" && after.placas < SALES_BONUS_SIGNS && after.placas < before.placas;
  return { ...after, bloqueadaPorPlaca };
}

export function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function matchesCodeOrAddress(
  term: string,
  item: Codes & { enderecoCurto?: string; bairro?: string },
) {
  return [item.codigoCordial, item.codigoMorar, item.enderecoCurto, item.bairro].some((value) =>
    normalizeSearch(value ?? "").includes(term),
  );
}

/** Busca do diálogo de troca: código Cordial, código Morar ou endereço. */
export function searchSwapCandidates(candidates: AgenciamentoBonusCandidate[], search: string) {
  const term = normalizeSearch(search);
  if (!term) return candidates;
  return candidates.filter((candidate) => matchesCodeOrAddress(term, candidate));
}

/** Busca do registro: nome do corretor, código Cordial ou código Morar de um imóvel da bonificação. */
export function bonusMatchesSearch(bonus: AgenciamentoBonus, search: string) {
  const term = normalizeSearch(search);
  if (!term) return true;
  if (normalizeSearch(bonus.corretorNome ?? "").includes(term)) return true;
  return (bonus.detalhe?.itens ?? []).some((item) =>
    [item.codigoCordial, item.codigoMorar].some((code) => normalizeSearch(code ?? "").includes(term)),
  );
}
