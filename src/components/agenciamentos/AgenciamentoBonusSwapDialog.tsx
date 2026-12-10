import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Search, Signpost } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { listBonusSwapCandidates } from "@/lib/agenciamentos/agenciamentos.functions";
import {
  bonusItemCodeLabel,
  describeBonusCompleteness,
  previewBonusSwap,
  searchSwapCandidates,
} from "@/lib/agenciamentos/bonus-items";
import { getBonusPeriodLabel } from "@/lib/agenciamentos/track";
import type {
  AgenciamentoBonus,
  AgenciamentoBonusCandidate,
  AgenciamentoBonusItem,
} from "@/types/agenciamento";
import { cn } from "@/lib/utils";

type Props = {
  target: { bonus: AgenciamentoBonus; item: AgenciamentoBonusItem } | null;
  onOpenChange: (open: boolean) => void;
  /** Lança erro com a mensagem a mostrar quando a troca é recusada. */
  onConfirm: (incluidoId: string, motivo: string) => Promise<void>;
};

function formatDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00.000`);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Troca um imóvel de bonificação pendente por outro agenciamento elegível do corretor. */
export function AgenciamentoBonusSwapDialog({ target, onOpenChange, onConfirm }: Props) {
  const listCandidates = useServerFn(listBonusSwapCandidates);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const bonusId = target?.bonus.id;
  const itemId = target?.item.itemId;
  useEffect(() => {
    setSearch("");
    setSelectedId(null);
    setMotivo("");
    setError(null);
  }, [bonusId, itemId]);

  const candidatesQuery = useQuery<AgenciamentoBonusCandidate[]>({
    queryKey: ["agenciamento-bonus-candidates", bonusId],
    queryFn: () => listCandidates({ data: { bonusId: bonusId ?? "" } }),
    enabled: Boolean(bonusId),
    staleTime: 0,
  });

  const candidates = useMemo(() => candidatesQuery.data ?? [], [candidatesQuery.data]);
  const filtered = useMemo(() => searchSwapCandidates(candidates, search), [candidates, search]);
  const selected = candidates.find((candidate) => candidate.agenciamentoId === selectedId) ?? null;

  const preview = useMemo(() => {
    if (!target || !selected) return null;
    return previewBonusSwap(
      target.bonus.detalhe?.itens ?? [],
      target.bonus.categoria,
      target.item.itemId,
      selected,
    );
  }, [selected, target]);

  const motivoOk = motivo.trim().length >= 3;
  const canConfirm = Boolean(selected && preview && !preview.bloqueadaPorPlaca && motivoOk && !submitting);
  const isSales = target?.bonus.categoria === "venda";

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !submitting && onOpenChange(open)}>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 sm:max-w-lg">
        <DialogHeader className="text-left">
          <DialogTitle className="text-base font-extrabold tracking-tight">Trocar imóvel da bonificação</DialogTitle>
          <DialogDescription className="text-xs">
            {target
              ? `Bonificação nº ${target.bonus.nivel} · ${getBonusPeriodLabel(target.bonus)} · sai ${bonusItemCodeLabel(target.item)}${target.item.enderecoCurto ? ` (${target.item.enderecoCurto})` : ""}`
              : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="relative mt-3">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground/40" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por código Cordial, Morar ou endereço"
            aria-label="Buscar agenciamento elegível por código Cordial, código Morar ou endereço"
            className="h-10 rounded-xl pl-9"
          />
        </div>

        <div className="mt-3 min-h-24 flex-1 overflow-y-auto rounded-xl border border-foreground/8">
          {candidatesQuery.isLoading ? (
            <p className="flex items-center justify-center gap-2 px-4 py-6 text-xs text-foreground/55">
              <Loader2 aria-hidden="true" className="size-4 animate-spin" /> Carregando agenciamentos elegíveis…
            </p>
          ) : candidatesQuery.isError ? (
            <p role="alert" className="px-4 py-6 text-center text-xs text-red-700">
              {candidatesQuery.error instanceof Error
                ? candidatesQuery.error.message
                : "Não foi possível carregar os agenciamentos elegíveis."}
            </p>
          ) : filtered.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-foreground/55">
              {candidates.length === 0
                ? "Nenhum agenciamento elegível: é preciso estar com o checklist completo, fora de outra bonificação e no mesmo ciclo."
                : "Nenhum agenciamento elegível para esta busca."}
            </p>
          ) : (
            <ul role="listbox" aria-label="Agenciamentos elegíveis" className="divide-y divide-foreground/6">
              {filtered.map((candidate) => {
                const active = candidate.agenciamentoId === selectedId;
                return (
                  <li key={candidate.agenciamentoId}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setSelectedId(candidate.agenciamentoId);
                        setError(null);
                      }}
                      className={cn(
                        "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 text-left transition-colors",
                        active ? "bg-[#174d61]/8" : "hover:bg-foreground/[0.03]",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 text-xs font-bold tabular-nums">
                          {bonusItemCodeLabel(candidate)}
                          {isSales && candidate.placaInstalada && (
                            <Signpost aria-label="Com placa" className="size-3 shrink-0 text-foreground/55" />
                          )}
                        </span>
                        <span className="block truncate text-[11px] text-foreground/58">
                          {[candidate.enderecoCurto, formatDate(candidate.dataAgenciamento)].filter(Boolean).join(" · ")}
                        </span>
                        <span className="block text-[10px] font-medium text-foreground/50">
                          Checklist completo · {candidate.validado ? "validado" : "aguardando validação"}
                          {candidate.mesmoCiclo ? "" : " · outro mês"}
                        </span>
                      </span>
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-5 shrink-0 items-center justify-center rounded-full border",
                          active ? "border-[#174d61] bg-[#174d61] text-white" : "border-foreground/20",
                        )}
                      >
                        {active && <Check className="size-3" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {preview && (
          <p
            className={cn(
              "mt-3 rounded-xl px-3 py-2 text-xs font-semibold",
              preview.bloqueadaPorPlaca || preview.incompleta
                ? "bg-amber-500/12 text-amber-900"
                : "bg-emerald-500/10 text-emerald-900",
            )}
          >
            {preview.bloqueadaPorPlaca
              ? "Esta troca deixaria a bonificação com menos de 4 imóveis com placa. Escolha um imóvel com placa."
              : preview.incompleta
                ? `A bonificação ficará com ${describeBonusCompleteness(preview)}.`
                : `A bonificação ficará ${preview.validos}/${preview.meta} válida.`}
          </p>
        )}

        <div className="mt-3 space-y-1.5">
          <Label htmlFor="bonus-swap-motivo" className="text-xs font-semibold">
            Motivo da troca
          </Label>
          <Textarea
            id="bonus-swap-motivo"
            value={motivo}
            onChange={(event) => setMotivo(event.target.value)}
            maxLength={500}
            rows={2}
            placeholder="Ex.: fotos verticais não foram entregues neste imóvel"
            className="resize-none rounded-xl text-sm"
          />
        </div>

        {error && (
          <p role="alert" className="mt-2 text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        <DialogFooter className="mt-4 gap-2">
          <Button type="button" variant="ghost" disabled={submitting} onClick={() => onOpenChange(false)}>
            Voltar
          </Button>
          <Button
            type="button"
            disabled={!canConfirm}
            onClick={async () => {
              if (!selected) return;
              setSubmitting(true);
              setError(null);
              try {
                await onConfirm(selected.agenciamentoId, motivo.trim());
              } catch (caught) {
                setError(caught instanceof Error ? caught.message : "Não foi possível trocar o imóvel.");
              } finally {
                setSubmitting(false);
              }
            }}
          >
            {submitting && <Loader2 aria-hidden="true" className="mr-1.5 size-4 animate-spin" />}
            Confirmar troca
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
