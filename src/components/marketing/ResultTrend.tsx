import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Table2,
} from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SelectionIndicator } from "@/components/operacao/SelectionIndicator";
import type { Grain, MarketingAnalytics } from "@/lib/marketing/analytics";
import { compactMarketingRange } from "@/lib/marketing/period-control";
import {
  bucketLabel,
  canCompare,
  datesForMetric,
  coverageLabel,
  formatValue,
  labelFor,
  metricIssue,
  percentChange,
  ratioMetric,
  readMetric,
  seriesFor,
  unitFor,
  type Key,
} from "./results-model";
const grains = { day: "Dia", week: "Semana", month: "Mês" } as const;
export type Investigation = {
  key: Key;
  grain: Grain;
  since: string;
  until: string;
  second?: Key;
  source?: "meta" | "google" | "manual";
};
const emptyTooltip = () => null;
function downloadRows(rows: string[][], date: string) {
  const text = rows
    .map((row) => row.map((field) => '"' + field.replaceAll('"', '""') + '"').join(";"))
    .join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "resultados-" + date + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function ResultTrend({
  data,
  metric,
  onSelect,
  options,
  grain,
  onGrainChange,
  onInvestigate,
  restore,
  google,
  report,
}: {
  data: MarketingAnalytics;
  metric: Key;
  options: Key[];
  grain: Grain;
  google: boolean;
  report: boolean;
  onSelect: (value: Key) => void;
  onGrainChange: (value: Grain) => void;
  onInvestigate: (value: Investigation) => void;
  restore?: Investigation;
}) {
  const { current, previous } = data;
  const [secondary, setSecondary] = useState<Key | undefined>(restore?.second);
  const second =
    google && secondary && metric !== secondary && options.includes(secondary)
      ? secondary
      : undefined;
  const compare = canCompare(current, previous, metric);
  const unit = unitFor(current, metric);
  const label = labelFor(metric, current);
  const display = (n: number | null, compact = false) => formatValue(n, metric, unit, compact);
  const secondDisplay = (n: number | null, compact = false) =>
    second ? formatValue(n, second, unitFor(current, second), compact) : "";
  const [tables, setTables] = useState({ report: true, overview: false });
  const surface = report ? "report" : "overview";
  const table = tables[surface];
  const [gaps, setGaps] = useState(false);
  const missing = useMemo(
    () =>
      datesForMetric(current, metric)
        .filter((p) => !p.observed)
        .map((p) => p.date),
    [current, metric],
  );
  const priorMissing = useMemo(
    () =>
      compare && previous
        ? datesForMetric(previous, metric)
            .filter((p) => !p.observed)
            .map((p) => p.date)
        : [],
    [compare, previous, metric],
  );
  const series = useMemo(
    () =>
      seriesFor(current, previous, grain, metric).map(({ item, prior }, index) => ({
        item,
        prior,
        index,
        x: item.since,
        now: readMetric(item, metric),
        before: compare && prior ? readMetric(prior, metric) : null,
        difference:
          compare && prior && !item.partial && !prior.partial && item.totalDays === prior.totalDays,
        second: second ? readMetric(item, second) : null,
      })),
    [current, previous, grain, metric, compare, second],
  );
  const [date, setDate] = useState(restore?.since);
  const focus = useRef<HTMLDivElement>(null);
  const id = useId();
  const [small, setSmall] = useState(false);
  useEffect(() => {
    const el = focus.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setSmall(entry.contentRect.width < 610));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const restoreDate = restore?.since;
  useEffect(() => {
    if (restoreDate) {
      focus.current?.focus({ preventScroll: true });
      focus.current?.scrollIntoView({ block: "center" });
    }
  }, [restoreDate]);
  const index = series.findIndex((r) => date && r.item.since <= date && date <= r.item.until);
  const point = series[index < 0 ? series.length - 1 : index];
  if (!point) return null;
  const active = point.index;
  const pick = (i: number) => {
    if (series[i]) setDate(series[i].x);
  };
  const source =
    metric === "leads" || metric === "cpl"
      ? (current.leadSource ?? undefined)
      : metric === "conversions" || metric === "costPerConversion"
        ? "google"
        : metric === "conversations"
          ? "meta"
          : undefined;
  const inspect = (row: typeof point) => {
    if (row.item.observedDays)
      onInvestigate({
        key: metric,
        grain,
        since: row.item.since,
        until: row.item.until,
        second,
        source,
      });
  };
  const axisLabel = (date: string) =>
    grain === "month"
      ? date.slice(5, 7) + "/" + date.slice(2, 4)
      : date.slice(8) + "/" + date.slice(5, 7);
  const hasData = series.some((s) => s.now !== null || s.second !== null || s.before !== null);
  const delta =
    point.difference && point.now !== null && point.before !== null
      ? point.now - point.before
      : null;
  const pct = percentChange(point.now, point.before);
  const secondaryLabel = second ? labelFor(second, current) : "";
  const diff =
    delta === null ? "" : (delta > 0 ? "+" : "") + display(delta) + (pct ? " (" + pct + ")" : "");
  const focusedLabel = [
    bucketLabel(point.item),
    label + " " + display(point.now),
    coverageLabel(point.item),
    compare && point.prior
      ? "Anterior " +
        bucketLabel(point.prior) +
        " " +
        display(point.before) +
        " " +
        coverageLabel(point.prior) +
        " " +
        diff
      : "",
    second ? secondaryLabel + " " + secondDisplay(point.second) : "",
  ]
    .filter(Boolean)
    .join(". ");
  const tableRows = [
    [
      "Período",
      label,
      "Cobertura",
      ...(second ? [secondaryLabel] : []),
      ...(compare ? ["Referência", "Anterior", "Cobertura anterior", "Diferença"] : []),
    ],
    ...series.map((row) => [
      bucketLabel(row.item),
      display(row.now),
      coverageLabel(row.item),
      ...(second ? [secondDisplay(row.second)] : []),
      ...(compare
        ? [
            row.prior ? bucketLabel(row.prior) : "—",
            display(row.before),
            row.prior ? coverageLabel(row.prior) : "—",
            !row.difference || row.before == null || row.now == null
              ? "—"
              : display(row.now - row.before),
          ]
        : []),
    ]),
  ];
  const formatKey = (n: number) => display(n, true);
  const bar = !ratioMetric(metric);
  return (
    <section className="result-chart" aria-labelledby={id}>
      <header>
        <h2 id={id}>Evolução dos resultados</h2>
        <div className="result-controls">
          <label className="result-choice">
            <select
              aria-label="Métrica do gráfico"
              value={metric}
              onChange={(e) => onSelect(e.target.value as Key)}
            >
              {options.map((k) => (
                <option key={k} value={k}>
                  {labelFor(k, current)}
                </option>
              ))}
            </select>
            <ChevronDown size={15} />
          </label>
          {google && (
            <label className="result-choice">
              <select
                aria-label="Segunda métrica do gráfico"
                value={second ?? ""}
                onChange={(e) => setSecondary((e.target.value as Key) || undefined)}
              >
                <option value="">+ Segunda métrica</option>
                {options
                  .filter((k) => k !== metric)
                  .map((k) => (
                    <option key={k} value={k}>
                      {labelFor(k, current)}
                    </option>
                  ))}
              </select>
              <ChevronDown size={15} />
            </label>
          )}
          <div
            className="op-segments result-grains"
            role="group"
            aria-label="Agrupamento do gráfico"
          >
            <SelectionIndicator value={grain} />
            {(Object.keys(grains) as Grain[]).map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={value === grain}
                onClick={() => onGrainChange(value)}
              >
                {grains[value]}
              </button>
            ))}
          </div>
        </div>
      </header>
      <div className="result-legend">
        <span>
          <i data-mark={bar ? "bar" : "current"} />
          {second ? label + " · esq." : "Atual"} · {compactMarketingRange(current.range, false)}
        </span>
        {compare && previous && (
          <span>
            <i data-mark="before" />
            Anterior · {compactMarketingRange(previous.range, false)}
          </span>
        )}
        {second && (
          <span>
            <i data-mark="second" />
            {secondaryLabel} · dir.
          </span>
        )}
        {previous && !compare && <span>Sem referência compatível</span>}
      </div>
      <div
        className="result-plot"
        ref={focus}
        role="slider"
        aria-label={label + " por " + grains[grain].toLowerCase()}
        aria-valuemin={1}
        aria-valuemax={series.length}
        aria-valuenow={active + 1}
        aria-valuetext={focusedLabel}
        aria-describedby={id + "-help"}
        tabIndex={0}
        onKeyDown={(e) => {
          if (
            ["ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp", "Home", "End", "Enter"].includes(
              e.key,
            )
          ) {
            e.preventDefault();
            if (e.key === "Enter") {
              if (point.item.observedDays) inspect(point);
              return;
            }
            pick(
              e.key === "Home"
                ? 0
                : e.key === "End"
                  ? series.length - 1
                  : active + (e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 1),
            );
          }
        }}
      >
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <ComposedChart
              data={series}
              margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              accessibilityLayer={false}
              onMouseMove={(e) => {
                if (e.activeTooltipIndex != null) pick(Number(e.activeTooltipIndex));
              }}
              onClick={(e) => {
                if (e.activeTooltipIndex != null) pick(Number(e.activeTooltipIndex));
              }}
              onTouchStart={(e) => {
                if (e.activeTooltipIndex != null) pick(Number(e.activeTooltipIndex));
              }}
            >
              <CartesianGrid vertical={false} stroke="var(--op-border)" strokeDasharray="3 4" />
              <XAxis
                dataKey="x"
                tickFormatter={axisLabel}
                tickMargin={10}
                height={36}
                tick={{ fontSize: 12, fill: "var(--op-muted)" }}
                minTickGap={small ? 38 : 24}
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                width={small ? 54 : 74}
                domain={[0, "auto"]}
                tickFormatter={formatKey}
                tick={{ fontSize: 12, fill: "var(--op-muted)" }}
                tickLine={false}
                axisLine={false}
              />
              {second && (
                <YAxis
                  yAxisId="secondary"
                  orientation="right"
                  width={small ? 56 : 78}
                  domain={[0, "auto"]}
                  tickFormatter={(n) => secondDisplay(n, true)}
                  tick={{ fontSize: 12, fill: "var(--chart-two)" }}
                  tickLine={false}
                  axisLine={false}
                />
              )}
              <Tooltip content={emptyTooltip} cursor={false} isAnimationActive={false} />
              <ReferenceLine x={point.x} stroke="var(--op-muted)" strokeDasharray="2 3" />
              {bar ? (
                <Bar
                  dataKey="now"
                  radius={[4, 4, 0, 0]}
                  fill="var(--chart-main)"
                  maxBarSize={44}
                  isAnimationActive={false}
                  activeBar={{ fill: "var(--op-ink)" }}
                />
              ) : (
                <Line
                  dataKey="now"
                  strokeWidth={2.5}
                  stroke="var(--chart-main)"
                  dot={series.length < 55 ? { r: 3 } : false}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              )}
              {compare && (
                <Line
                  dataKey="before"
                  stroke="var(--chart-prior)"
                  strokeDasharray="5 5"
                  strokeWidth={2.25}
                  dot={series.length < 55 ? { r: 2.75, fill: "var(--op-card)" } : false}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              )}
              {second && (
                <Line
                  yAxisId="secondary"
                  dataKey="second"
                  stroke="var(--chart-two)"
                  strokeWidth={2.5}
                  dot={series.length < 55 ? { r: 3 } : false}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <p>{metricIssue(current, metric) ?? "Sem distribuição por dia para esta métrica."}</p>
        )}
      </div>
      <span className="sr-only" id={id + "-help"}>
        Use as setas para navegar na série e Enter para abrir as campanhas do intervalo.
      </span>
      <div className="result-point" role="group" aria-label="Valores do ponto selecionado">
        <div className="result-point-date">
          <button
            aria-label="Ponto anterior"
            onClick={() => pick(active - 1)}
            disabled={active === 0}
          >
            <ChevronLeft size={17} />
          </button>
          <span>
            <b>{bucketLabel(point.item)}</b>
            <small>{coverageLabel(point.item)}</small>
          </span>
          <button
            aria-label="Próximo ponto"
            onClick={() => pick(active + 1)}
            disabled={active === series.length - 1}
          >
            <ChevronRight size={17} />
          </button>
        </div>
        <div>
          <small>{label}</small>
          <b>{display(point.now)}</b>
        </div>
        {compare && (
          <div>
            <small>{point.prior ? bucketLabel(point.prior) : "Anterior"}</small>
            <b>{display(point.before)}</b>
            {point.prior?.partial && <small>{coverageLabel(point.prior)}</small>}
          </div>
        )}
        {delta !== null && (
          <div>
            <small>Diferença</small>
            <b>{diff}</b>
          </div>
        )}
        {second && (
          <div>
            <small>{secondaryLabel}</small>
            <b>{secondDisplay(point.second)}</b>
          </div>
        )}
        <button
          className="result-link"
          disabled={!point.item.observedDays}
          onClick={() => inspect(point)}
        >
          Ver campanhas <ArrowUpRight size={15} />
        </button>
      </div>
      <footer>
        <span>
          Atual · {current.daily.length - missing.length} de {current.daily.length} dias com
          observação
          {compare && previous && (
            <>
              {" · "}Anterior · {previous.daily.length - priorMissing.length} de{" "}
              {previous.daily.length} dias
            </>
          )}
        </span>
        {(missing.length > 0 || priorMissing.length > 0) && (
          <button className="result-link" onClick={() => setGaps(!gaps)} aria-expanded={gaps}>
            Ver datas ausentes ({missing.length + priorMissing.length})
          </button>
        )}
        <button
          className="result-link"
          onClick={() => setTables((old) => ({ ...old, [surface]: !old[surface] }))}
          aria-expanded={table}
        >
          <Table2 size={16} />
          {table ? "Ocultar tabela" : "Ver tabela"}
        </button>
        {report && (
          <button
            className="result-link"
            onClick={() => downloadRows(tableRows, current.range.until)}
          >
            <Download size={16} />
            Baixar série
          </button>
        )}
      </footer>
      {gaps && (missing.length > 0 || priorMissing.length > 0) && (
        <div className="result-missing">
          <p>
            Sem observação de {label.toLocaleLowerCase("pt-BR")} nestas datas. A série mantém os
            intervalos em branco.
          </p>
          {!!missing.length && <strong>Período atual · </strong>}
          {missing.map((date) => (
            <button
              className="result-link"
              key={date}
              onClick={() => {
                onGrainChange("day");
                setDate(date);
                focus.current?.focus();
              }}
            >
              {compactMarketingRange({ since: date, until: date })}
            </button>
          ))}
          {!!priorMissing.length && (
            <p>
              <strong>Período anterior · </strong>
              {priorMissing
                .map((date) => compactMarketingRange({ since: date, until: date }))
                .join(", ")}
            </p>
          )}
        </div>
      )}
      {table && (
        <div className="result-table" role="region" tabIndex={0} aria-label="Valores do gráfico">
          <table>
            <caption className="sr-only">
              Evolução de {label} · {grains[grain]}
            </caption>
            <thead>
              <tr>
                {tableRows[0].map((name) => (
                  <th scope="col" key={name}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {series.map((row, i) => (
                <tr key={row.x}>
                  <th scope="row">
                    <button
                      className="result-link"
                      disabled={!row.item.observedDays}
                      onClick={() => inspect(row)}
                    >
                      {bucketLabel(row.item)}
                    </button>
                  </th>
                  {tableRows[i + 1].slice(1).map((value, n) => (
                    <td key={n}>{value}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
