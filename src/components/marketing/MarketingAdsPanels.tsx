import { useRef, useState } from "react";
import { AlertTriangle, Clock3, Ellipsis, RefreshCw, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-mock";
import type { getMetaCampaignInventory } from "@/lib/ads/campaign-inventory.functions";
import { cn } from "@/lib/utils";
import type { CampaignPeriodStats, DateRange } from "@/services/marketing-insights";
import {
  aggregateWindow,
  bucketSeries,
  quotient,
  type CampaignSort,
} from "@/lib/marketing/analytics";
import { formatValue, reason } from "./results-model";
import { CampaignTile } from "./CampaignTile";
const PLATFORM_LABEL = { meta: "Meta Ads", google: "Google Ads" };
function SyncState({ stat, detailed = false }: { stat: CampaignPeriodStats; detailed?: boolean }) {
  const c = stat.campaign;
  if (c.syncStatus === "error")
    return (
      <span className="inline-flex items-center gap-1 text-red-800">
        <AlertTriangle className="size-3" />
        Falha na sincronização{detailed && c.syncError ? `: ${c.syncError}` : ""}
      </span>
    );
  if (c.syncStatus === "partial")
    return (
      <span className="inline-flex items-center gap-1 text-amber-900">
        <AlertTriangle className="size-3" />
        Dados parciais
      </span>
    );
  if (c.syncStatus === "queued" || c.syncStatus === "syncing")
    return (
      <span className="inline-flex items-center gap-1 text-primary">
        <Clock3 className="size-3" />
        {c.syncStatus === "queued" ? "Na fila" : "Sincronizando"}
      </span>
    );
  if (c.collectionCoverage === "error")
    return <span className="text-red-800">Falha na coleta do período</span>;
  if (c.collectionCoverage === "partial")
    return <span className="text-amber-900">Coleta parcial</span>;
  if (
    c.collectionCoverage === "complete" &&
    !c.dailyMetrics.some(
      (day) =>
        day.date >= (c.collectionRange?.since ?? "") &&
        day.date <= (c.collectionRange?.until ?? ""),
    )
  )
    return <span className="text-foreground/65">Consulta concluída sem entrega</span>;
  if (c.collectionCoverage === "unavailable")
    return <span className="text-foreground/65">Sem coleta confirmada no período</span>;
  if (!c.platform) return detailed ? <span>Registro manual</span> : null;
  if (!c.lastSyncedAt) return <span className="text-foreground/65">Aguardando dados</span>;
  const stale = Date.now() - new Date(c.lastSyncedAt).getTime() > 48 * 60 * 60 * 1000;
  return stale || detailed ? (
    <span className={stale ? "text-amber-900" : "text-foreground/65"}>
      {stale ? "Desatualizado" : "Última sincronização"}
      {detailed
        ? ` · ${new Date(c.lastSyncedAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`
        : ""}
    </span>
  ) : null;
}
function CampaignActions({
  stat,
  syncingId,
  onSync,
  onOpen,
}: {
  stat: CampaignPeriodStats;
  syncingId: string | null;
  onSync?: (id: string) => void;
  onOpen: (id: string, trigger?: HTMLElement) => void;
}) {
  const c = stat.campaign;
  const [open, setOpen] = useState(false);
  const openingDetail = useRef(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          className="size-11 shrink-0 rounded-lg sm:size-9"
          aria-label={`Ações e sincronização de ${c.name}`}
          ref={triggerRef}
        >
          <Ellipsis className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        onCloseAutoFocus={(e) => {
          if (openingDetail.current) {
            e.preventDefault();
            openingDetail.current = false;
          }
        }}
        align="end"
        className="op-surface w-72 max-w-[calc(100vw-24px)] rounded-xl"
      >
        <p className="break-words text-sm font-semibold">{c.name}</p>
        <p className="mt-2 text-xs capitalize text-foreground/70">
          {c.imobiliaria} · {c.platform ? PLATFORM_LABEL[c.platform] : c.channel}
        </p>
        <div className="mt-2 text-xs">
          <SyncState stat={stat} detailed />
        </div>
        <Button
          variant="outline"
          className="mt-3 h-10 w-full justify-start"
          onClick={(event) => {
            openingDetail.current = true;
            setOpen(false);
            onOpen(c.id, triggerRef.current ?? event.currentTarget);
          }}
        >
          Abrir ficha da campanha
        </Button>
        {c.externalCampaignId && onSync && (
          <Button
            variant="ghost"
            className="mt-1 h-10 w-full justify-start"
            disabled={syncingId === c.id || ["queued", "syncing"].includes(c.syncStatus ?? "")}
            onClick={() => onSync(c.id)}
          >
            <RefreshCw
              className={cn(
                "size-4",
                syncingId === c.id && "animate-spin motion-reduce:animate-none",
              )}
            />
            Solicitar sincronização
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
const criteria = {
  name: "nome, em ordem alfabética",
  leads: "mais leads reportados",
  updated: "atualização mais recente",
  clicks: "mais cliques",
  spend: "maior investimento",
};
export function CampaignGallery({
  stats,
  range,
  showFinancial,
  syncingId,
  onSync,
  onOpen,
  onViewAll,
  sort,
  total,
}: {
  stats: CampaignPeriodStats[];
  range: DateRange;
  showFinancial: boolean;
  syncingId: string | null;
  sort: CampaignSort;
  total: number;
  onSync?: (id: string) => void;
  onOpen: (id: string, trigger?: HTMLElement) => void;
  onViewAll?: () => void;
}) {
  const session = useSession();
  const cache = useQueryClient();
  return (
    <section aria-label="Campanhas do período">
      <header className="mkt-gallery-heading">
        <div>
          <h2>
            {onViewAll ? "Campanhas em destaque" : "Campanhas"} <span>{total}</span>
          </h2>
          <p>
            {onViewAll ? `Primeiras ${Math.min(total, 3)} por ` : "Ordenação por "}
            {criteria[sort]}
          </p>
        </div>
        {onViewAll && (
          <button className="result-link" onClick={onViewAll}>
            Ver todas <ArrowUpRight size={16} />
          </button>
        )}
      </header>
      <div className="campaign-gallery">
        {(onViewAll ? stats.slice(0, 3) : stats).map((stat) => {
          const c = stat.campaign;
          const inventory =
            c.platform === "meta" && session && session.perfil !== "meta_reviewer"
              ? cache.getQueryData<Awaited<ReturnType<typeof getMetaCampaignInventory>>>([
                  "marketing",
                  "campaign-inventory",
                  session.id,
                  session.perfil,
                  c.id,
                ])
              : undefined;
          const photo =
            inventory?.agency === c.imobiliaria &&
            inventory.account === c.externalAccountId?.replace(/^act_/, "")
              ? inventory.ads.find((a) => a.thumbnail)?.thumbnail
              : null;
          const window = aggregateWindow([c], range, showFinancial);
          const t = window.totals;
          const google = c.platform === "google";
          const messaging =
            c.channel === "WhatsApp" || stat.conversionEvent === "Conversa iniciada";
          const traffic = c.objective === "Visitas" || google;
          const recognition = c.objective === "Reconhecimento";
          const lead = c.objective === "Leads qualificados" || c.objective === "Captação";
          const kind = messaging
            ? "message"
            : google
              ? "search"
              : traffic
                ? "traffic"
                : lead
                  ? "form"
                  : recognition
                    ? "awareness"
                    : "other";
          const main = messaging
            ? "conversations"
            : traffic
              ? "clicks"
              : recognition
                ? "impressions"
                : "leads";
          const result = t[main];
          const completeResult =
            main === "impressions"
              ? c.dailyMetrics.every((d) => d.impressions != null)
              : main === "conversations"
                ? c.dailyMetrics.every(
                    (d) => d.conversionEvent === "Conversa iniciada" && d.conversions != null,
                  )
                : true;
          const cost =
            main === "leads"
              ? t.cpl
              : t.state === "complete" && completeResult
                ? quotient(t.spend, result)
                : null;
          const metric = {
            leads: "Leads",
            clicks: "Cliques",
            impressions: "Impressões",
            conversations: "Conversas",
          }[main];
          const price = {
            leads: "CPL",
            clicks: "CPC",
            impressions: "CPM",
            conversations: "Por conversa",
          }[main];
          const series = bucketSeries(
            window.daily,
            window.daily.length > 120 ? "month" : window.daily.length > 36 ? "week" : "day",
          ).map((bucket) => bucket[main]);
          const figures = [];
          if (result !== null && t.state !== "empty" && t.observed > 0)
            figures.push({ label: metric, value: formatValue(result, main) });
          if (showFinancial && cost != null && t.currency)
            figures.push({
              label: price,
              value: formatValue(main === "impressions" ? cost * 1000 : cost, "cpl", t.currency),
            });
          if (showFinancial && t.spend != null && t.currency)
            figures.push({
              label: t.state === "partial" ? "Subtotal" : "Investimento",
              value: formatValue(t.spend, "spend", t.currency),
            });
          const coverage =
            t.state === "empty"
              ? "Sem veiculação no período"
              : !stat.hasData
                ? c.syncStatus === "error"
                  ? "Conexão indisponível"
                  : "Sem observação no período"
                : t.state === "restricted"
                  ? reason.restricted
                  : t.state === "complete"
                    ? c.status === "Pausada"
                      ? "Histórico no período"
                      : "Dados do período"
                    : reason[t.state];
          return (
            <CampaignTile
              key={c.id}
              name={c.name}
              agency={c.imobiliaria}
              platform={c.platform}
              objective={messaging ? "Mensagens" : c.objective}
              kind={kind}
              status={c.status}
              photo={photo}
              figures={figures}
              coverage={coverage}
              series={series}
              onOpen={(trigger) => onOpen(c.id, trigger)}
              actions={
                <CampaignActions
                  stat={stat}
                  syncingId={syncingId}
                  onOpen={onOpen}
                  onSync={onSync}
                />
              }
            />
          );
        })}
      </div>
    </section>
  );
}
