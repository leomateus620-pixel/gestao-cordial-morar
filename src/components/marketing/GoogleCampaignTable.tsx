import { useEffect, useState, type RefObject } from "react";
import { ArrowUpRight, Columns3, ChevronLeft, ChevronRight } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type {
  GoogleMarketingOverview,
  GoogleMarketingSort,
} from "@/lib/marketing/google-overview.types";
import { GoogleSelect } from "./GoogleAdsPrimitives";
import { googleMetricLabel } from "./google-metrics";
import {
  campaignColumns,
  compactColumns,
  defaultColumns,
  googleColumnsFromPreference,
  toggleGoogleColumn,
  type CampaignColumn,
} from "./google-campaign-columns";
import "./google-campaigns.css";
import { CampaignTile } from "./CampaignTile";
import { googleTrendBuckets } from "./google-metrics";

const sortOptions: Array<{ value: GoogleMarketingSort; label: string }> = [
  { value: "name_asc", label: "Nome A–Z" },
  { value: "name_desc", label: "Nome Z–A" },
  { value: "status_asc", label: "Status registrado" },
  { value: "updated_desc", label: "Mais recentes" },
];
export function GoogleCampaignTable({
  data,
  onSelect,
  onViewAll,
  onPage,
  onSort,
  canViewFinancialInsights = false,
  preferenceKey,
  campaignButtons,
}: {
  data: GoogleMarketingOverview;
  onSelect: (id: string) => void;
  onViewAll?: () => void;
  onPage: (page: number) => void;
  onSort: (sort: GoogleMarketingSort) => void;
  canViewFinancialInsights?: boolean;
  preferenceKey?: string;
  campaignButtons: RefObject<Map<string, HTMLButtonElement>>;
}) {
  const [compact, setCompact] = useState(false);
  const [columnState, setColumnState] = useState<{
    key?: string;
    columns: CampaignColumn[] | null;
  }>({ key: preferenceKey, columns: null });
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setCompact(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!preferenceKey) {
      setColumnState({ key: preferenceKey, columns: null });
      return;
    }
    try {
      const raw = localStorage.getItem(preferenceKey);
      setColumnState({
        key: preferenceKey,
        columns: raw ? googleColumnsFromPreference(JSON.parse(raw)) : null,
      });
    } catch {
      setColumnState({ key: preferenceKey, columns: null });
    }
  }, [preferenceKey]);
  const currentColumns = columnState.key === preferenceKey ? columnState.columns : null;
  const visibleColumns = currentColumns ?? (compact ? compactColumns : defaultColumns);
  const allowedColumns = campaignColumns.filter(
    (column) =>
      canViewFinancialInsights || !["cpc", "cost", "costPerConversion"].includes(column.key),
  );
  const columns = allowedColumns.filter((column) => visibleColumns.includes(column.key));
  function updateColumns(next: CampaignColumn[] | null) {
    setColumnState({ key: preferenceKey, columns: next });
    if (preferenceKey) {
      try {
        if (next) localStorage.setItem(preferenceKey, JSON.stringify(next));
        else localStorage.removeItem(preferenceKey);
      } catch {
        /* The current selection still works when storage is unavailable. */
      }
    }
  }
  const metricSorts: Array<{ value: GoogleMarketingSort; label: string }> = [
    { value: "clicks_desc", label: "Mais cliques" },
    { value: "impressions_desc", label: "Mais impressões" },
    { value: "conversions_desc", label: "Mais conversões" },
    { value: "ctr_desc", label: "Maior CTR" },
    ...(canViewFinancialInsights
      ? [
          { value: "cost_desc" as const, label: "Maior custo" },
          { value: "cpc_desc" as const, label: "Maior CPC" },
          { value: "cost_per_conversion_desc" as const, label: "Maior custo/conversão" },
        ]
      : []),
  ];
  return (
    <section className="mkt-google-gallery" aria-labelledby="google-campaigns-title">
      <header className="mkt-gallery-heading">
        <div className="gads-campaign-heading">
          <h2 id="google-campaigns-title">{onViewAll ? "Campanhas em destaque" : "Campanhas"}</h2>
          <span
            className="gads-campaign-count"
            aria-label={`${data.total} campanhas no escopo selecionado`}
          >
            {data.total.toLocaleString("pt-BR")}
          </span>
        </div>
        {onViewAll ? (
          <>
            <p>{[...sortOptions, ...metricSorts].find((o) => o.value === data.sort)?.label}</p>
            <button className="result-link" onClick={onViewAll}>
              Ver todas <ArrowUpRight size={16} />
            </button>
          </>
        ) : (
          <div className="gads-campaign-actions">
            <GoogleSelect
              label="Ordenar campanhas"
              value={data.sort}
              onValueChange={(value) => onSort(value as GoogleMarketingSort)}
              options={[
                ...sortOptions,
                ...(data.scope.agency && (data.scope.accountId || data.accounts.length === 1)
                  ? metricSorts
                  : []),
              ]}
              className="gads-campaign-sort"
            />
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className="gads-control gads-columns-button">
                  <Columns3 size={15} aria-hidden="true" />
                  Métricas
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                sideOffset={8}
                collisionPadding={12}
                className="gads-popover gads-columns-panel"
                aria-label="Personalizar métricas"
              >
                <fieldset>
                  <legend>Detalhes de cada campanha</legend>
                  {allowedColumns.map((column) => (
                    <label key={column.key} className="gads-column-option">
                      <input
                        type="checkbox"
                        checked={visibleColumns.includes(column.key)}
                        onChange={(event) =>
                          updateColumns(
                            toggleGoogleColumn(visibleColumns, column.key, event.target.checked),
                          )
                        }
                      />
                      <span>{column.label}</span>
                    </label>
                  ))}
                </fieldset>
                <button
                  type="button"
                  className="gads-control gads-columns-reset"
                  onClick={() => updateColumns(null)}
                >
                  Restaurar padrão
                </button>
              </PopoverContent>
            </Popover>
          </div>
        )}
      </header>
      {data.items.length ? (
        <div className="campaign-gallery">
          {(onViewAll ? data.items.slice(0, 3) : data.items).map((campaign) => {
            const coverage = {
              partial: "Dados parciais",
              empty: "Sem veiculação no período",
              pending: "Na fila de coleta",
              error: "Falha na coleta",
              unavailable: "Sem coleta confirmada",
              complete: campaign.status === "Pausada" ? "Histórico no período" : "Dados do período",
            }[campaign.coverage];
            const status = campaign.status || "Indisponível";
            const metric = (key: Exclude<CampaignColumn, "status" | "type">) =>
              googleMetricLabel(key, campaign.metrics, campaign.currency, campaign.coverage);
            const conversion = Number(campaign.metrics.conversions) > 0;
            const figures = [
              conversion
                ? { label: "Conversões", value: metric("conversions") }
                : { label: "Cliques", value: metric("clicks") },
            ];
            if (canViewFinancialInsights)
              figures.push(
                conversion
                  ? { label: "Por conversão", value: metric("costPerConversion") }
                  : { label: "CPC", value: metric("cpc") },
                { label: "Investimento", value: metric("cost") },
              );
            const series = googleTrendBuckets(
              campaign.dailySeries,
              data.scope.since,
              data.scope.until,
              (campaign.dailySeries?.length ?? 0) > 120
                ? "month"
                : (campaign.dailySeries?.length ?? 0) > 36
                  ? "week"
                  : "day",
            );
            const values =
              series?.map((d) => {
                const v = conversion ? d.metrics.conversions : d.metrics.clicks;
                return v == null ? null : Number(v);
              }) ?? [];
            return (
              <CampaignTile
                key={campaign.id}
                platform="google"
                name={campaign.name}
                agency={campaign.agency}
                objective={
                  campaign.channelType === "SEARCH"
                    ? "Pesquisa"
                    : campaign.channelType || "Google Ads"
                }
                kind={campaign.channelType === "SEARCH" ? "search" : "traffic"}
                status={status}
                figures={figures.filter((f) => f.value !== "—")}
                series={values}
                coverage={coverage}
                buttonRef={(element) => {
                  if (element) campaignButtons.current.set(campaign.id, element);
                  else campaignButtons.current.delete(campaign.id);
                }}
                onOpen={() => onSelect(campaign.id)}
                extra={
                  columns.length > 0 && !onViewAll ? (
                    <details>
                      <summary>Outras métricas</summary>
                      <dl>
                        {columns.map(({ key, label }) => (
                          <div key={key}>
                            <dt title={key === "status" ? "Status da conta Google Ads" : undefined}>
                              {label}
                            </dt>
                            <dd>
                              {key === "status"
                                ? status +
                                  (campaign.deliveryStatus === "ELIGIBLE"
                                    ? " · Qualificada"
                                    : campaign.deliveryStatus === "LIMITED"
                                      ? " · Limitada"
                                      : campaign.deliveryStatus === "NOT_ELIGIBLE"
                                        ? " · Sem entrega"
                                        : "")
                                : key === "type"
                                  ? (campaign.channelType ?? "—")
                                  : metric(key)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  ) : undefined
                }
              />
            );
          })}
        </div>
      ) : (
        <div className="gads-campaign-empty">
          <p>Nenhuma campanha encontrada neste escopo.</p>
        </div>
      )}
      {!onViewAll && data.total > data.pageSize && (
        <nav className="gads-campaign-pagination" aria-label="Paginação das campanhas Google">
          <span>
            Página {data.page} de {Math.ceil(data.total / data.pageSize)}
          </span>
          <div>
            <button
              type="button"
              className="gads-control"
              disabled={data.page <= 1}
              onClick={() => onPage(data.page - 1)}
            >
              <ChevronLeft size={14} aria-hidden="true" />
              Anterior
            </button>
            <button
              type="button"
              className="gads-control"
              disabled={data.page * data.pageSize >= data.total}
              onClick={() => onPage(data.page + 1)}
            >
              Próxima
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </nav>
      )}
    </section>
  );
}
