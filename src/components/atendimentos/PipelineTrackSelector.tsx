import { House, KeyRound, Clock3 } from "lucide-react";
import type { CommercialTrack } from "@/lib/atendimentos/track";
import { SelectionIndicator } from "@/components/operacao/SelectionIndicator";

const options = [
  { id: "venda", label: "Vendas", Icon: KeyRound },
  { id: "aluguel", label: "Aluguéis", Icon: House },
] as const;
type Props = {
  value: CommercialTrack;
  onChange: (track: CommercialTrack) => void;
  counts: Record<CommercialTrack, { total: number; overdue: number }>;
  pending?: boolean;
};
export function PipelineTrackSelector({ value, onChange, counts, pending }: Props) {
  return (
    <div
      role="tablist"
      aria-label="Trilha comercial"
      className="op-segments att-tracks"
      data-track={value}
    >
      <SelectionIndicator value={value} />
      {options.map(({ id, label, Icon }, idx) => {
        const { total, overdue } = counts[id];
        return (
          <button
            type="button"
            role="tab"
            key={id}
            aria-selected={id === value}
            tabIndex={id === value ? 0 : -1}
            onClick={() => onChange(id)}
            onKeyDown={(event) => {
              const next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? 1
                    : ["ArrowLeft", "ArrowRight"].includes(event.key)
                      ? 1 - idx
                      : null;
              if (next === null) return;
              event.preventDefault();
              event.currentTarget.parentElement?.querySelectorAll("button")[next].focus();
              onChange(options[next].id);
            }}
            aria-label={
              pending
                ? label + " · aguardando dados"
                : label + ": " + total + " ativos, " + overdue + " em atraso"
            }
          >
            <Icon size={17} aria-hidden />
            <span>{label}</span>
            {pending ? (
              <span aria-hidden className="op-skeleton att-count-pending" />
            ) : (
              <>
                <strong>{total}</strong>
                {overdue > 0 && (
                  <span className="att-late-count" title={overdue + " em atraso"}>
                    <Clock3 size={13} aria-hidden />
                    {overdue}
                  </span>
                )}
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
