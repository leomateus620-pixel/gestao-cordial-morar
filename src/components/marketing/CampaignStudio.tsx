import { Check, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import "./campaign-studio.css";
import "./studio.css";

export const studioField = "studio-input";

export function StudioSteps({
  steps,
  active,
  onSelect,
}: {
  steps: ReadonlyArray<{ label: string; icon: LucideIcon }>;
  active: number;
  onSelect: (step: number) => void;
}) {
  return (
    <ol className="studio-steps" aria-label="Etapas da campanha">
      {steps.map(({ label, icon: Icon }, index) => (
        <li key={label}>
          <button
            type="button"
            className="studio-step"
            title={`Etapa ${index + 1} de ${steps.length} · ${label}`}
            aria-current={active === index ? "step" : undefined}
            onClick={() => onSelect(index)}
          >
            <span className="studio-step-icon">
              <Icon size={17} aria-hidden="true" />
            </span>
            <span>{label}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

export function StudioCard({
  title,
  icon: Icon,
  action,
  field,
  children,
  className,
}: {
  title: string;
  icon?: LucideIcon;
  action?: ReactNode;
  field?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn("studio-card", className)}
      data-field={field}
      tabIndex={field ? -1 : undefined}
    >
      <header>
        <h3>
          {Icon && <Icon size={17} aria-hidden="true" />}
          {title}
        </h3>
        {action}
      </header>
      {children}
    </section>
  );
}

export function StudioField({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("studio-field", className)}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export function StudioChoice({
  label,
  detail,
  icon: Icon,
  selected,
  disabled,
  onClick,
}: {
  label: string;
  detail?: string;
  icon: LucideIcon;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="studio-choice"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="studio-step-icon">
        <Icon size={17} aria-hidden="true" />
      </span>
      <span className="studio-choice-label">
        {label}
        {detail && <small>{detail}</small>}
      </span>
      {selected && <Check size={16} className="studio-check" aria-hidden="true" />}
    </button>
  );
}

export function StudioReviewCard({
  title,
  icon,
  onEdit,
  children,
}: {
  title: string;
  icon: LucideIcon;
  onEdit: () => void;
  children: ReactNode;
}) {
  return (
    <StudioCard
      title={title}
      icon={icon}
      action={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onEdit}
          aria-label={`Editar ${title.toLowerCase()}`}
        >
          Editar
        </Button>
      }
    >
      <dl className="studio-facts">{children}</dl>
    </StudioCard>
  );
}

export function StudioFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children || "—"}</dd>
    </div>
  );
}
