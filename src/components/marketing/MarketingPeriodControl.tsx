import { useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { ptBR } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  calendarDay,
  comparisonLabels,
  compactMarketingRange,
  dayCount,
  periodPresets,
  validateMarketingPeriod,
  type Comparison,
} from "@/lib/marketing/period-control";
import { shiftCompetence } from "@/services/marketing-insights";
import type { MarketingDashboardQuery } from "@/lib/marketing/query-state";
import type { DateRange } from "@/services/marketing-insights";

export function MarketingPeriodControl({
  query,
  ranges,
  onChange,
  timeZone = "America/Sao_Paulo",
}: {
  query: MarketingDashboardQuery;
  ranges: { current: DateRange; previous: DateRange };
  onChange: (patch: Partial<MarketingDashboardQuery>) => void;
  timeZone?: string;
}) {
  const [open, setOpen] = useState(false);
  const today = calendarDay(new Date(), timeZone);
  const effective = query.history ? "off" : query.comparison;
  const compare = effective !== "off";
  function apply(patch: Partial<MarketingDashboardQuery>) {
    onChange({ history: undefined, ...patch });
    setOpen(false);
  }
  const appliedError =
    query.since || query.until
      ? validateMarketingPeriod(query.since ?? "", query.until ?? "")
      : null;
  const [draft, setDraft] = useState(ranges.current);
  const [month, setMonth] = useState(query.competence);
  const [error, setError] = useState<string | null>(null);
  const date = (value: string) => new Date(`${value}T12:00:00`);
  const iso = (value: Date | undefined) =>
    value
      ? `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`
      : "";
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setDraft(
            appliedError ? { since: query.since ?? "", until: query.until ?? "" } : ranges.current,
          );
          setMonth(ranges.current.since.slice(0, 7));
          setError(appliedError);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="mkt-period-trigger"
          aria-label={`Período: ${compactMarketingRange(ranges.current)}. ${comparisonLabels[effective]}`}
        >
          <CalendarDays className="size-4 shrink-0" />
          <span>{query.history ? "Todo o período" : compactMarketingRange(ranges.current)}</span>
          <ChevronDown className="size-3.5 shrink-0" />
        </Button>
      </PopoverTrigger>
      <label className="mkt-compare">
        <span>
          {compare
            ? "vs. " +
              compactMarketingRange(
                ranges.previous,
                ranges.previous.since.slice(0, 4) !== ranges.current.since.slice(0, 4),
              )
            : query.history
              ? "Desde a primeira observação"
              : "Sem comparação"}
        </span>
        {!query.history && (
          <>
            <ChevronDown size={14} />
            <select
              aria-label="Regra de comparação"
              value={effective}
              onChange={(e) => onChange({ comparison: e.target.value as Comparison })}
            >
              {Object.entries(comparisonLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </>
        )}
      </label>
      {appliedError && (
        <span role="alert" className="basis-full text-xs text-red-800">
          Intervalo inválido. Exibindo o mês selecionado. Abra o período para revisar as datas.
        </span>
      )}
      <PopoverContent align="start" collisionPadding={12} className="op-surface mkt-period-panel">
        <div className="mkt-presets">
          <h2>Período</h2>
          {periodPresets(today).map(({ label, since, until }) => (
            <button
              type="button"
              key={label}
              aria-pressed={
                !query.history && ranges.current.since === since && ranges.current.until === until
              }
              onClick={() => apply({ since, until })}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={!!query.history}
            onClick={() => apply({ history: "all", since: undefined, until: undefined })}
          >
            Todo o período disponível
          </button>
          <p>O histórico completo começa no primeiro dado disponível e desativa a comparação.</p>
        </div>
        <div className="mkt-custom-period">
          <h2>Personalizado</h2>
          <div className="mt-3 flex items-center justify-between gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Voltar um mês"
              onClick={() => setMonth(shiftCompetence(month, -1))}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Input
              type="month"
              aria-label="Mês e ano"
              className="min-w-0 h-10 flex-1"
              value={month}
              max={today.slice(0, 7)}
              onChange={(e) => {
                if (e.target.value) setMonth(e.target.value);
              }}
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label="Próximo mês"
              disabled={month >= today.slice(0, 7)}
              onClick={() => setMonth(shiftCompetence(month, 1))}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
          <Calendar
            locale={ptBR}
            mode="range"
            disabled={{ after: date(today) }}
            month={date(`${month}-01`)}
            onMonthChange={(value) => setMonth(iso(value).slice(0, 7))}
            selected={{
              from: draft.since ? date(draft.since) : undefined,
              to: draft.until ? date(draft.until) : undefined,
            }}
            onSelect={(range) => {
              setDraft({ since: iso(range?.from), until: iso(range?.to) });
              setError(null);
            }}
            className="mx-auto max-w-full"
          />
          <div className="grid grid-cols-2 gap-2">
            <label className="min-w-0 text-xs font-medium">
              Desde
              <Input
                type="date"
                className="mt-1 h-10 w-full min-w-0 px-2 text-xs"
                value={draft.since}
                onChange={(event) => {
                  setDraft({ ...draft, since: event.target.value });
                  setError(null);
                }}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "marketing-period-error" : undefined}
              />
            </label>
            <label className="min-w-0 text-xs font-medium">
              Até
              <Input
                type="date"
                className="mt-1 h-10 w-full min-w-0 px-2 text-xs"
                value={draft.until}
                onChange={(event) => {
                  setDraft({ ...draft, until: event.target.value });
                  setError(null);
                }}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "marketing-period-error" : undefined}
              />
            </label>
          </div>
          {error && (
            <p id="marketing-period-error" role="alert" className="mt-2 text-xs text-red-800">
              {error}
            </p>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            {timeZone} · Datas inclusivas
            {ranges.current.until === today ? " · Dia em andamento" : ""}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {comparisonLabels[effective]}
            {compare && " · " + compactMarketingRange(ranges.previous)}
            {compare &&
              dayCount(ranges.current) !== dayCount(ranges.previous) &&
              " · Ajustado ao fim do mês"}
          </p>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (month > today.slice(0, 7)) {
                  setError("Escolha um mês até o atual.");
                  return;
                }
                apply({ competence: month, since: undefined, until: undefined });
              }}
            >
              Usar mês selecionado
            </Button>
            <Button
              size="sm"
              onClick={() => {
                const problem =
                  validateMarketingPeriod(draft.since, draft.until) ??
                  (draft.until > today ? "Escolha uma data final até hoje." : null);
                setError(problem);
                if (!problem) {
                  apply({ since: draft.since, until: draft.until });
                }
              }}
            >
              Aplicar intervalo
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
