import { useEffect, useRef, useState } from "react";
import { useApp } from "@/store/app-store";
import { cn } from "@/lib/utils";

const options = [
  { id: "todas" as const, label: "Todas", color: "var(--system-primary)" },
  { id: "cordial" as const, label: "Cordial", color: "var(--cordial-primary)" },
  { id: "morar" as const, label: "Morar", color: "var(--morar-primary)" },
];

type AgencyId = (typeof options)[number]["id"];
type CatalogAgency = AgencyId | "ambas";
const catalogOptions = [
  ...options,
  { id: "ambas", label: "Ambas", color: "var(--system-primary)" },
] as const;

type SwitcherProps = { className?: string } & (
  | { includeBoth: true; value: CatalogAgency; onChange: (value: CatalogAgency) => void }
  | { includeBoth?: false; value?: AgencyId; onChange?: (value: AgencyId) => void }
);

export function AgencySwitcher(props: SwitcherProps = {}) {
  const { value, className, includeBoth } = props;
  const controlled = value !== undefined;
  const agency = useApp((s) => s.agency);
  const setAgency = useApp((s) => s.setAgency);
  const [activeAgency, setActiveAgency] = useState<CatalogAgency>(value ?? agency);
  const displayedAgency = includeBoth ? value : activeAgency;
  const pendingFrame = useRef<number | null>(null);
  const pointerHandled = useRef(false);

  useEffect(() => {
    if (!includeBoth) setActiveAgency(value ?? agency);
  }, [agency, includeBoth, value]);

  useEffect(
    () => () => {
      if (pendingFrame.current !== null) window.cancelAnimationFrame(pendingFrame.current);
    },
    [],
  );

  const changeAgency = (nextAgency: CatalogAgency) => {
    if (props.includeBoth) return props.onChange(nextAgency);
    if (nextAgency === "ambas") return;
    setActiveAgency(nextAgency);
    if (controlled) return props.onChange?.(nextAgency);

    if (pendingFrame.current !== null) window.cancelAnimationFrame(pendingFrame.current);
    if (agency === nextAgency) {
      pendingFrame.current = null;
      return;
    }

    pendingFrame.current = window.requestAnimationFrame(() => {
      pendingFrame.current = window.requestAnimationFrame(() => {
        setAgency(nextAgency);
        pendingFrame.current = null;
      });
    });
  };

  return (
    <div
      className={cn(
        "glass-panel flex w-full min-w-0 gap-0.5 rounded-full p-0.5 sm:max-w-xs",
        className,
      )}
    >

      {(includeBoth ? catalogOptions : options).map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={displayedAgency === o.id}
          onPointerDown={(event) => {
            if (includeBoth) return;
            if (event.pointerType === "mouse" && event.button !== 0) return;
            pointerHandled.current = true;
            changeAgency(o.id);
          }}
          onClick={() => {
            if (pointerHandled.current) {
              pointerHandled.current = false;
              return;
            }
            changeAgency(o.id);
          }}
          onKeyDown={(event) => {
            if (!includeBoth && (event.key === "Enter" || event.key === " ")) changeAgency(o.id);
          }}
          style={displayedAgency === o.id ? { background: o.color, color: "#fff" } : undefined}
          className={cn(
            "min-h-9 min-w-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap select-none touch-manipulation [-webkit-tap-highlight-color:transparent] transition-[background-color,color,box-shadow] duration-75 ease-out motion-reduce:transition-none",
            controlled ? "flex-none" : "flex-1 truncate",
            displayedAgency === o.id
              ? "shadow-[0_6px_18px_-6px_rgba(23,27,33,0.35)]"
              : "text-foreground/60 [@media(hover:hover)]:hover:text-foreground/85",
          )}

        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
