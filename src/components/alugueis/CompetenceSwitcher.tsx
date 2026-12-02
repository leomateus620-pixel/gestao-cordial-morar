import { ChevronDown, ChevronLeft, ChevronRight, LocateFixed } from "lucide-react";
import {
  COMPETENCE_PATTERN,
  formatCompetenceLong,
  shiftCompetence,
} from "@/lib/rentals/competence-nav";
import { currentRentalCompetence } from "@/lib/rentals/receipt-model";
import { cn } from "@/lib/utils";
import type { RentalBrand } from "@/types/rental";
import "./rental-competence.css";

const months = Array.from({ length: 12 }, (_, i) => i + 1);

export function CompetenceSwitcher({
  value,
  onChange,
  compact = false,
  brand,
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  compact?: boolean;
  brand?: RentalBrand | "todas";
  className?: string;
}) {
  const current = currentRentalCompetence();
  const [year, month] = value.split("-");
  const position = value === current ? "current" : value < current ? "past" : "future";
  const previous = shiftCompetence(value, -1);
  const next = shiftCompetence(value, 1);
  return (
    <div
      role="group"
      aria-label="Competência"
      className={cn("rental-period", compact && "rental-period-compact", className)}
      data-rental-brand={brand}
      data-period={position}
      onKeyDown={(event) => {
        if ((event.target as HTMLElement).tagName === "INPUT") return;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          onChange(event.key === "ArrowLeft" ? previous : next);
        }
      }}
    >
      <label className="rental-month-picker">
        <span className="rental-calendar" aria-hidden="true">
          <span className="rental-calendar-binding">
            <i />
            <i />
          </span>
          <span className="rental-calendar-year">{year}</span>
          <span className="rental-calendar-months">
            {months.map((m) => (
              <i key={m} data-selected={m === Number(month) || undefined} />
            ))}
          </span>
        </span>
        <span className="rental-period-caption">
          <span className="rental-period-label">
            Competência
            {position !== "current" && (
              <span className="rental-period-relation">
                {position === "past" ? "Anterior" : "Futura"}
              </span>
            )}
          </span>
          <span key={value} className="rental-period-value" aria-live="polite">
            {formatCompetenceLong(value)}
            <ChevronDown size={15} aria-hidden />
          </span>
        </span>
        <input
          type="month"
          aria-label="Escolher mês e ano"
          value={value}
          title="Escolher mês e ano"
          onClick={(e) => {
            try {
              e.currentTarget.showPicker?.();
            } catch {
              /* O campo continua editável pelo teclado. */
            }
          }}
          onChange={(e) => {
            if (COMPETENCE_PATTERN.test(e.target.value)) onChange(e.target.value);
          }}
        />
      </label>
      <div className="rental-month-controls">
        <div className="rental-month-arrows">
          <button
            type="button"
            aria-label="Mês anterior"
            title={"Voltar para " + formatCompetenceLong(previous)}
            onClick={() => onChange(previous)}
          >
            <ChevronLeft aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Próximo mês"
            title={"Avançar para " + formatCompetenceLong(next)}
            onClick={() => onChange(next)}
          >
            <ChevronRight aria-hidden />
          </button>
        </div>
        <button
          type="button"
          className="rental-month-current"
          disabled={value === current}
          aria-current={value === current ? "date" : undefined}
          onClick={() => onChange(current)}
        >
          <LocateFixed aria-hidden size={16} />
          Mês atual
        </button>
      </div>
    </div>
  );
}
