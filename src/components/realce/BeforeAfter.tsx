import { useState } from "react";
import { ChevronsLeftRight } from "lucide-react";
import { cn } from "@/lib/utils";

const modes = { compare: "Comparar", before: "Original", after: "Realçada" } as const;
type Mode = keyof typeof modes;
type ImageStatus = "loading" | "ready" | "error";

export function BeforeAfter({
  before,
  after,
  ratio,
  afterLabel,
  onRetry,
}: {
  before: string;
  after: string;
  ratio: number;
  afterLabel: string;
  onRetry: () => void;
}) {
  const [mode, setMode] = useState<Mode>("compare");
  const [pos, setPos] = useState(50);
  const [original, setOriginal] = useState<ImageStatus>("loading");
  const [result, setResult] = useState<ImageStatus>("loading");
  const states = mode === "compare" ? [original, result] : [mode === "before" ? original : result];
  const ready = states.every((s) => s === "ready");
  const failed = states.includes("error");
  const split = mode === "compare" ? pos : mode === "before" ? 100 : 0;
  const aspect = Number.isFinite(ratio) && ratio > 0 ? ratio : 4 / 3;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1" role="group" aria-label="Visualização da foto">
        {(Object.keys(modes) as Mode[]).map((value) => (
          <button
            type="button"
            key={value}
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
            className={cn(
              "min-h-11 rounded-lg border px-3 text-sm font-medium",
              mode === value ? "border-primary bg-primary/10 text-primary" : "border-border",
            )}
          >
            {modes[value]}
          </button>
        ))}
      </div>
      <div
        className="relative mx-auto w-full select-none overflow-hidden rounded-xl bg-muted focus-within:ring-2 focus-within:ring-ring"
        style={{ aspectRatio: aspect, maxWidth: `calc(55dvh * ${aspect})` }}
      >
        <img
          src={after}
          alt="Foto realçada"
          aria-hidden={mode === "before"}
          onLoad={() => setResult("ready")}
          onError={() => setResult("error")}
          className="absolute inset-0 size-full object-contain"
          draggable={false}
        />
        <img
          src={before}
          alt="Foto original"
          aria-hidden={mode === "after"}
          onLoad={() => setOriginal("ready")}
          onError={() => setOriginal("error")}
          className="absolute inset-0 size-full object-contain"
          style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
          draggable={false}
        />
        {ready ? (
          <>
            {mode !== "after" && (
              <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/80 px-2 py-1 text-xs font-semibold text-white">
                Original
              </span>
            )}
            {mode !== "before" && (
              <span className="pointer-events-none absolute right-2 top-2 rounded-md bg-black/80 px-2 py-1 text-xs font-semibold text-white">
                {afterLabel}
              </span>
            )}
            {mode === "compare" && (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_0_1px_#0008]"
                  style={{ left: `${pos}%` }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 grid size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-black shadow-md"
                  style={{ left: `clamp(1.25rem, ${pos}%, calc(100% - 1.25rem))` }}
                >
                  <ChevronsLeftRight size={18} />
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={pos}
                  aria-label="Divisor entre original e realçada"
                  aria-valuetext={`${pos}% da foto original`}
                  onChange={(e) => setPos(e.currentTarget.valueAsNumber)}
                  className="absolute inset-0 m-0 size-full cursor-ew-resize touch-pan-y opacity-0"
                />
              </>
            )}
          </>
        ) : (
          <div className="absolute inset-0 grid place-content-center gap-2 bg-muted px-3 text-center text-sm">
            {failed ? (
              <>
                <p role="alert">Não foi possível abrir a imagem da prévia.</p>
                <button
                  type="button"
                  onClick={onRetry}
                  className="min-h-11 font-semibold text-primary underline"
                >
                  Carregar novamente
                </button>
              </>
            ) : (
              <p role="status">Carregando prévia…</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
