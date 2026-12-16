import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  inspectionKeyProblem,
  MAX_KEY_DESCRIPTION,
  MAX_KEY_QUANTITY,
  MAX_KEYS,
  type InspectionKey,
} from "@/lib/vistoria/inspection-keys";
import { X } from "lucide-react";
import { useId } from "react";

export function InspectionKeys({
  value,
  onChange,
}: {
  value: InspectionKey[];
  onChange: (keys: InspectionKey[]) => void;
}) {
  const id = useId();
  const problem = inspectionKeyProblem(value);
  const update = (index: number, patch: Partial<InspectionKey>) =>
    onChange(value.map((key, i) => (i === index ? { ...key, ...patch } : key)));

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-xs font-semibold text-foreground/60">Chaves e controles</legend>
      {value.map((key, i) => {
        const error = problem?.index === i ? problem : null;
        const count = key.descricao.trim().length;
        return (
          <div
            key={i}
            className="mb-2 grid grid-cols-[4.5rem_minmax(0,1fr)_2.75rem] items-start gap-x-2 gap-y-1"
          >
            <Input
              aria-label={`Quantidade do item ${i + 1}`}
              aria-invalid={error?.field === "quantidade"}
              aria-describedby={error?.field === "quantidade" ? id : undefined}
              type="number"
              min={0}
              max={MAX_KEY_QUANTITY}
              className="h-11"
              value={key.quantidade}
              onChange={(e) => update(i, { quantidade: Number(e.target.value) || 0 })}
            />
            <Textarea
              aria-label={`Descrição da chave ou controle ${i + 1}`}
              aria-invalid={error?.field === "descricao"}
              aria-describedby={`${id}-count-${i}${error?.field === "descricao" ? " " + id : ""}`}
              placeholder="Ex.: chave da porta principal"
              rows={2}
              className="max-h-72 resize-y [field-sizing:content]"
              value={key.descricao}
              onChange={(e) => update(i, { descricao: e.target.value })}
            />
            <button
              type="button"
              aria-label={`Remover chave ou controle ${i + 1}`}
              className="grid size-11 place-items-center"
              onClick={() => onChange(value.filter((_, j) => j !== i))}
            >
              <X className="size-4" />
            </button>
            <span
              id={`${id}-count-${i}`}
              className="col-start-2 text-right text-xs text-foreground/65"
            >
              {count}/{MAX_KEY_DESCRIPTION} caracteres
            </span>
            {error && (
              <p id={id} role="alert" className="col-span-full text-xs text-destructive">
                {error.message}
              </p>
            )}
          </div>
        );
      })}
      {problem && problem.index === undefined && (
        <p role="alert" className="text-xs text-destructive">
          {problem.message}
        </p>
      )}
      <button
        type="button"
        disabled={value.length >= MAX_KEYS}
        className="min-h-11 text-sm font-medium text-primary disabled:opacity-50"
        onClick={() => onChange([...value, { descricao: "", quantidade: 1 }])}
      >
        + Chave/controle
      </button>
    </fieldset>
  );
}
