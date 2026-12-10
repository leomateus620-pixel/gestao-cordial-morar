import { ArrowLeftRight, Signpost } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  bonusItemCodeLabel,
  bonusItemStatusText,
  bonusItemTone,
  describeBonusCompleteness,
  getBonusCompleteness,
  type BonusItemTone,
} from "@/lib/agenciamentos/bonus-items";
import type { AgenciamentoBonus, AgenciamentoBonusItem } from "@/types/agenciamento";
import { cn } from "@/lib/utils";

type Props = {
  bonus: AgenciamentoBonus;
  /** Abre o agenciamento do chip. */
  onOpenItem?: (agenciamentoId: string) => void;
  canSwap?: (bonus: AgenciamentoBonus, item: AgenciamentoBonusItem) => boolean;
  onSwap?: (bonus: AgenciamentoBonus, item: AgenciamentoBonusItem) => void;
  className?: string;
};

const toneClass: Record<BonusItemTone, string> = {
  valido: "border-emerald-600/25 bg-emerald-500/10 text-emerald-900",
  aguardando: "border-amber-500/35 bg-amber-500/12 text-amber-900",
  invalido: "border-red-500/35 bg-red-500/10 text-red-900",
};

const dotClass: Record<BonusItemTone, string> = {
  valido: "bg-emerald-600",
  aguardando: "bg-amber-500",
  invalido: "bg-red-500",
};

/** Imóveis que compõem uma bonificação, em chips com os códigos Cordial e Morar. */
export function AgenciamentoBonusItems({ bonus, onOpenItem, canSwap, onSwap, className }: Props) {
  const detail = bonus.detalhe;
  if (!detail || bonus.status === "cancelada") return null;

  const summary = getBonusCompleteness(bonus);
  const frozen = bonus.status === "aprovada" || bonus.status === "paga";
  const isSales = bonus.categoria === "venda";

  return (
    <div className={cn("min-w-0", className)}>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold uppercase tracking-[0.07em] text-foreground/45">
        <span>{frozen ? "Imóveis desta bonificação" : "Imóveis"}</span>
        {summary && (!frozen || summary.incompleta) && (
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 normal-case tracking-normal",
              summary.incompleta ? "bg-red-500/10 text-red-800" : "bg-emerald-500/10 text-emerald-800",
            )}
          >
            {describeBonusCompleteness(summary)}
          </span>
        )}
      </p>

      {detail.itens.length === 0 ? (
        <p className="mt-1.5 text-[11px] text-foreground/52">Nenhum imóvel vinculado.</p>
      ) : (
        <TooltipProvider delayDuration={150}>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {detail.itens.map((item) => {
              const tone = bonusItemTone(item);
              const label = bonusItemCodeLabel(item);
              const statusText = bonusItemStatusText(item);
              const secondary = item.conta ? item.enderecoCurto : (item.motivos[0] ?? item.enderecoCurto);
              const agenciamentoId = item.agenciamentoId;
              const openable = Boolean(agenciamentoId && onOpenItem);
              const swappable = Boolean(agenciamentoId && onSwap && canSwap?.(bonus, item));
              return (
                <li
                  key={item.itemId}
                  className={cn(
                    "inline-flex max-w-full items-stretch overflow-hidden rounded-lg border",
                    toneClass[tone],
                  )}
                >
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        disabled={!openable}
                        aria-label={`${label}${item.enderecoCurto ? `, ${item.enderecoCurto}` : ""}. ${statusText}`}
                        onClick={() => {
                          if (agenciamentoId && onOpenItem) onOpenItem(agenciamentoId);
                        }}
                        className={cn(
                          "flex min-w-0 items-center gap-1.5 px-2 py-1 text-left",
                          openable && "transition-colors hover:bg-white/50",
                        )}
                      >
                        <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", dotClass[tone])} />
                        <span className="shrink-0 text-[11px] font-bold tabular-nums">{label}</span>
                        {isSales && item.placaInstalada && (
                          <Signpost aria-label="Com placa" className="size-3 shrink-0 opacity-70" />
                        )}
                        {secondary && (
                          <span className="min-w-0 max-w-[9.5rem] truncate text-[10px] font-medium opacity-70">
                            {secondary}
                          </span>
                        )}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-64 text-xs">
                      <p className="font-semibold">{statusText}</p>
                      {item.enderecoCurto && <p className="opacity-80">{item.enderecoCurto}</p>}
                      {isSales && <p className="opacity-80">{item.placaInstalada ? "Com placa" : "Sem placa"}</p>}
                    </TooltipContent>
                  </Tooltip>
                  {swappable && (
                    <button
                      type="button"
                      onClick={() => onSwap?.(bonus, item)}
                      aria-label={`Trocar o imóvel ${label}`}
                      className="flex shrink-0 items-center gap-1 border-l border-current/15 px-1.5 text-[10px] font-bold transition-colors hover:bg-white/60"
                    >
                      <ArrowLeftRight aria-hidden="true" className="size-3" />
                      Trocar
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </TooltipProvider>
      )}
    </div>
  );
}
