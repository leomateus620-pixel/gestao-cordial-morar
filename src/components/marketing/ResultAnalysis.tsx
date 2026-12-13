import { useState, useMemo } from "react";
import {
  ArrowUpRight,
  CircleDollarSign,
  Goal,
  Megaphone,
  MousePointer2,
  UsersRound,
  Wallet,
  ChartNoAxesCombined,
  ChevronDown,
} from "lucide-react";
import type {
  MarketingAnalytics,
  SourceTotals,
  WindowTotals,
  Grain,
} from "@/lib/marketing/analytics";
import { bucketSeries } from "@/lib/marketing/analytics";
import {
  calendarDay,
  compactMarketingRange,
  comparisonLabels,
  dayCount,
  type Comparison,
} from "@/lib/marketing/period-control";
import {
  comparisonIssue,
  formatValue,
  labelFor,
  metricIssue,
  metricOptions,
  percentChange,
  provider,
  readMetric,
  reason,
  unitFor,
  type Key,
} from "./results-model";
import { ResultTrend, type Investigation } from "./ResultTrend";
import "./results.css";

/** The x position includes every calendar bucket. A missing observation breaks the path. */
export function Sparkline({
  values,
  bars = false,
}: {
  values: Array<number | null>;
  bars?: boolean;
}) {
  const numbers = values.filter((v): v is number => v != null);
  if (numbers.length < 2 || !numbers.some((v) => v > 0)) return null;
  const width = 150,
    height = 32,
    max = Math.max(...numbers);
  const step = width / values.length;
  const y = (v: number) => height - ((height - 3) * v) / max;
  const coords = values.map((v, i) => (v == null ? null : [step * (i + 0.5), y(v)]));
  return (
    <svg
      className="result-spark"
      viewBox="0 0 150 34"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {bars ? (
        coords.map(
          (point, i) =>
            point && (
              <rect
                key={i}
                rx={Math.min(2, step / 5)}
                x={point[0] - Math.min(5, step * 0.36)}
                y={point[1]}
                width={Math.min(10, step * 0.72)}
                height={height - point[1]}
                fill="currentColor"
              />
            ),
        )
      ) : (
        <>
          <path
            d={coords
              .map((point, i) => (point ? (coords[i - 1] ? "L" : "M") + point.join(" ") : ""))
              .join(" ")}
            stroke="currentColor"
            strokeWidth="2"
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          {coords.map(
            (p, i) =>
              p &&
              (!coords[i + 1] || !coords[i - 1]) && (
                <circle key={i} cx={p[0]} cy={p[1]} r="1.65" fill="currentColor" />
              ),
          )}
        </>
      )}
    </svg>
  );
}
function Indicator({
  data,
  metric,
  selected,
  onSelect,
}: {
  data: MarketingAnalytics;
  metric: Key;
  selected: boolean;
  onSelect: () => void;
}) {
  const { current, previous } = data;
  const value = readMetric(current.totals, metric),
    unit = unitFor(current, metric);
  const issue = metricIssue(current, metric);
  const note = useMemo(
    () => comparisonIssue(current, previous, metric),
    [current, previous, metric],
  );
  const delta =
    !note && previous ? percentChange(value, readMetric(previous.totals, metric)) : null;
  const Icon =
    metric === "spend"
      ? Wallet
      : metric === "leads"
        ? UsersRound
        : metric === "conversions"
          ? Goal
          : metric === "clicks"
            ? MousePointer2
            : CircleDollarSign;
  const series = useMemo(
    () =>
      bucketSeries(
        current.daily,
        current.daily.length > 200 ? "month" : current.daily.length > 45 ? "week" : "day",
      ).map((row) => readMetric(row, metric)),
    [current, metric],
  );
  return (
    <button className="result-stat" data-metric={metric} aria-pressed={selected} onClick={onSelect}>
      <span className="result-label">
        <Icon size={17} />
        {labelFor(metric, current)}
      </span>
      <strong title={value === null ? (issue ?? undefined) : undefined}>
        {formatValue(value, metric, unit)}
      </strong>
      <span className="result-foot">
        {note ??
          (delta && previous ? (
            <span title={compactMarketingRange(previous.range)}>
              {delta} <span>vs. anterior</span>
            </span>
          ) : previous && readMetric(previous.totals, metric) === 0 ? (
            "Base anterior zero"
          ) : metric === "cpl" ? (
            "Por lead reportado"
          ) : metric === "conversions" ? (
            "Atribuição do Google"
          ) : metric === "spend" ? (
            unit
          ) : (
            "No período"
          ))}
      </span>
      {!issue && value !== null && (
        <Sparkline values={series} bars={["spend", "leads", "conversions"].includes(metric)} />
      )}
    </button>
  );
}
function ActiveCampaigns({ current, onClick }: { current: WindowTotals; onClick: () => void }) {
  const { active, campaigns } = current.totals;
  const composition = Object.entries(current.statuses).sort((a, b) =>
    a[0].localeCompare(b[0], "pt-BR"),
  );
  const label = composition.map(([s, n]) => `${s} · ${n}`).join(", ");
  return (
    <button className="result-stat" data-metric="active" onClick={onClick} title={label}>
      <span className="result-label">
        <Megaphone size={17} />
        Campanhas ativas
        <ArrowUpRight className="ml-auto" size={16} />
      </span>
      <strong>
        {active}
        <small> de {campaigns}</small>
      </strong>
      <span className="result-foot">Status atual</span>
      <span className="result-stack" role="img" aria-label={label || "Nenhuma campanha"}>
        {composition.map(([status, n]) => (
          <span key={status} data-state={status} style={{ flex: n }} />
        ))}
      </span>
    </button>
  );
}
function SourceRow({ s, financial }: { s: SourceTotals; financial: boolean }) {
  const google = s.source === "google",
    ratio = google ? "costPerConversion" : "cpl",
    results = google ? "conversions" : "leads";
  return (
    <div className="result-source">
      <div>
        <strong>
          {provider[s.source]} · <span className="capitalize">{s.agency}</span>
        </strong>
        <small>
          {s.account ? "Conta " + s.account : "Sem conta vinculada"}
          {s.timezone ? " · " + s.timezone : ""}
        </small>
      </div>
      <div>
        {s.campaigns} {s.campaigns === 1 ? "campanha" : "campanhas"}
        <small>{s.complete} com coleta completa</small>
        {s.missingDates?.length > 0 && (
          <details className="result-source-gaps">
            <summary>
              {s.missingDates.length} {s.missingDates.length === 1 ? "dia" : "dias"} sem observação
            </summary>
            <small>
              {s.missingDates
                .map((date) => compactMarketingRange({ since: date, until: date }))
                .join(", ")}
            </small>
          </details>
        )}
      </div>
      <div>
        <strong>{formatValue(s[results], results)}</strong>{" "}
        {google ? "conversões" : "leads reportados"}
        <small>
          {formatValue(s.clicks, "clicks")} cliques
          {s.conversations != null
            ? " · " + formatValue(s.conversations, "conversations") + " conversas"
            : ""}
        </small>
      </div>
      {financial && (
        <div>
          <strong>{formatValue(s.spend, "spend", s.currency)}</strong>
          <small>{reason[s.state]}</small>
        </div>
      )}
      {financial && (
        <div>
          {google ? "Custo por conversão" : "CPL"}
          <small>{formatValue(s[ratio], ratio, s.currency)}</small>
        </div>
      )}
    </div>
  );
}
function OriginBreakdown({
  data,
  financial,
  report,
}: {
  data: WindowTotals;
  financial: boolean;
  report: boolean;
}) {
  const google = data.sources.filter((s) => s.source === "google");
  const distinct = new Set(data.sources.map((s) => s.source));
  const mixed = distinct.size > 1;
  const showSpend = financial && data.totals.state !== "restricted";
  return (
    <details
      className="result-sources"
      open={
        report ||
        data.totals.complete < data.totals.campaigns ||
        !["complete", "empty", "restricted"].includes(data.totals.state)
      }
    >
      <summary>
        <span>Como se compõe o resultado</span>
        {distinct.size > 0 && (
          <span className="result-composition">
            {[...distinct].map((source) => {
              const rows = data.sources.filter((s) => s.source === source);
              return (
                <span key={source}>
                  {provider[source]}{" "}
                  {rows.length === 1 && showSpend && rows[0].spend != null ? (
                    <b>
                      {formatValue(rows[0].spend, "spend", rows[0].currency)}
                      {rows[0].state === "partial" ? " (parcial)" : ""}
                    </b>
                  ) : (
                    <b>{rows.reduce((a, s) => a + s.campaigns, 0)} campanhas</b>
                  )}
                </span>
              );
            })}
          </span>
        )}
        <ChevronDown size={16} />
      </summary>
      {data.sources.map((s, i) => (
        <SourceRow key={i} s={s} financial={showSpend} />
      ))}
      <p>
        {data.leadSource && (
          <>
            Os leads são os reportados pela origem, antes da importação no CRM.{" "}
            {showSpend && (
              <>
                O CPL divide o gasto {data.leadSource === "meta" ? "da Meta" : "manual"} pelos leads
                desse canal.{" "}
              </>
            )}
          </>
        )}
        {google.length > 0 && (
          <>
            O Google pode atribuir frações de uma conversão.{" "}
            {mixed &&
              (showSpend
                ? "Essas conversões ficam fora do CPL."
                : "Essas conversões não são leads reportados.")}
          </>
        )}
        {showSpend && data.totals.unallocated != null && (
          <>
            {" "}
            {formatValue(data.totals.unallocated, "spend", data.totals.currency)} em lançamentos
            manuais sem distribuição diária.
          </>
        )}
      </p>
      {data.totals.complete < data.totals.campaigns && (
        <p>Confira as conexões e a última coleta antes de comparar os subtotais.</p>
      )}
    </details>
  );
}
export function ResultAnalysis({
  data,
  financial,
  google,
  comparison,
  onInvestigate,
  onActive,
  restore,
  report = false,
}: {
  data: MarketingAnalytics;
  financial: boolean;
  google: boolean;
  comparison: Comparison;
  onInvestigate: (selection: Investigation) => void;
  onActive: () => void;
  restore?: Investigation;
  report?: boolean;
}) {
  const { current, previous } = data;
  const [selection, select] = useState<Key | undefined>(restore?.key);
  const [grain, setGrain] = useState<Grain | undefined>(restore?.grain);
  const choices = metricOptions(current, financial, google);
  const googleMetrics =
    google || (!current.leadSource && current.sources.some((s) => s.source === "google"));
  const selected =
    selection && choices.includes(selection)
      ? selection
      : financial
        ? "spend"
        : googleMetrics
          ? "clicks"
          : "leads";
  const days = dayCount(current.range),
    inProgress = current.range.until === calendarDay();
  const indicators: Key[] = financial
    ? [
        "spend",
        googleMetrics ? "conversions" : "leads",
        googleMetrics ? "costPerConversion" : "cpl",
      ]
    : ["clicks", googleMetrics ? "conversions" : "leads", "impressions"];
  return (
    <div className="result-section">
      <header className="result-scope">
        <span>
          <b>{current.totals.campaigns} campanhas</b> · {compactMarketingRange(current.range)}
          {inProgress ? " · Dia em andamento" : ""}
        </span>
        <span>
          {previous ? (
            <>
              {comparisonLabels[comparison]} · {compactMarketingRange(previous.range)}
              {days !== dayCount(previous.range) ? " (ajuste de calendário)" : ""}
            </>
          ) : (
            "Sem comparação"
          )}
        </span>
      </header>
      <div className="result-stats">
        {indicators.map((metric) => (
          <Indicator
            key={metric}
            data={data}
            metric={metric}
            selected={metric === selected}
            onSelect={() => select(metric)}
          />
        ))}
        <ActiveCampaigns current={current} onClick={onActive} />
      </div>
      {!financial && (
        <p className="text-sm text-muted-foreground">
          Acesso financeiro restrito. Os volumes disponíveis estão no gráfico.
        </p>
      )}
      <ResultTrend
        data={data}
        metric={selected}
        onSelect={select}
        options={choices}
        grain={grain ?? (days > 365 ? "month" : days > 92 ? "week" : "day")}
        onGrainChange={setGrain}
        onInvestigate={onInvestigate}
        restore={restore}
        google={google}
        report={report}
      />
      <OriginBreakdown data={current} financial={financial} report={report} />
    </div>
  );
}
