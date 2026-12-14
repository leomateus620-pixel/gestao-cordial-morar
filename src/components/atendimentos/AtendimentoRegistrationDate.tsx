import { cn } from "@/lib/utils";

const timeZone = "America/Sao_Paulo";
const day = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone });
const hour = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short", timeZone });

export function AtendimentoRegistrationDate({
  criadoEm,
  prominent = false,
}: {
  criadoEm: string;
  prominent?: boolean;
}) {
  const date = new Date(criadoEm);
  return (
    <span
      className={cn(
        "block text-xs tabular-nums",
        prominent
          ? "basis-full text-[13px] font-semibold text-[var(--att-ink)]"
          : "my-0.5 text-[var(--att-ink-secondary)]",
      )}
    >
      {Number.isFinite(date.getTime()) ? (
        <time dateTime={criadoEm}>
          {prominent ? "Cadastrado em" : "Cadastro ·"} {day.format(date)} às {hour.format(date)}
        </time>
      ) : (
        "Data de cadastro não informada"
      )}
    </span>
  );
}
