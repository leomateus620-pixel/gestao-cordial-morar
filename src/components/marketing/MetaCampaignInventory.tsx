import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDownUp, ImageIcon, Pause, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useSession } from "@/lib/auth-mock";
import { useMarketingActions } from "@/hooks/useMarketingActions";
import {
  getMetaCampaignInventory,
  pauseMetaCampaignAd,
} from "@/lib/ads/campaign-inventory.functions";
import {
  enqueueMetaEntityInsights,
  listMetaEntityInsights,
} from "@/lib/ads/entity-insights.functions";
import type { EntityInsightRow } from "@/lib/ads/entity-insights.model";
import type { MarketingCampaign } from "@/types/marketing";
import { googleMetricValue, googleRatio } from "./google-metrics";
import { CampaignHierarchyInsights } from "./CampaignHierarchyInsights";

const statuses: Record<string, string> = {
  ACTIVE: "Ativo",
  PAUSED: "Pausado",
  CAMPAIGN_PAUSED: "Campanha pausada",
  ADSET_PAUSED: "Conjunto pausado",
  PENDING_REVIEW: "Em análise",
  DISAPPROVED: "Reprovado",
  IN_PROCESS: "Em processamento",
  WITH_ISSUES: "Com problemas",
  ARCHIVED: "Arquivado",
  DELETED: "Excluído",
  PENDING_BILLING_INFO: "Faturamento pendente",
};
const availability: Record<string, string> = {
  queued: "Coleta na fila",
  submitting: "Solicitando dados à Meta",
  polling: "Meta preparando resultados",
  collecting: "Importando resultados",
  partial: "Coleta parcial",
  failed: "Falha na coleta",
  uncertain: "Coleta aguardando confirmação",
  cancelled: "Coleta cancelada",
};
type AdRow = Awaited<ReturnType<typeof getMetaCampaignInventory>>["ads"][number];
type Sort = "name" | "spend" | "results" | "cost";

function result(row: EntityInsightRow | undefined, kind: "leads" | "conversations") {
  return kind === "conversations" ? (row?.conversations ?? null) : (row?.leads ?? null);
}

export function MetaCampaignInventory({
  campaign,
  range,
  showFinancial = false,
}: {
  showFinancial?: boolean;
  campaign: MarketingCampaign;
  range: { since: string; until: string };
}) {
  const session = useSession();
  const permissions = useMarketingActions();
  const inventoryFn = useServerFn(getMetaCampaignInventory);
  const read = useServerFn(listMetaEntityInsights);
  const enqueue = useServerFn(enqueueMetaEntityInsights);
  const pause = useServerFn(pauseMetaCampaignAd);
  const qc = useQueryClient();
  const queryKey = [
    "marketing",
    "campaign-inventory",
    session?.id,
    session?.perfil,
    campaign.id,
  ] as const;
  const inventory = useQuery({
    queryKey,
    queryFn: () => inventoryFn({ data: { campaignId: campaign.id } }),
    enabled: Boolean(session) && session?.perfil !== "meta_reviewer",
    staleTime: 5 * 60_000,
    retry: false,
  });
  const scope = {
    campaignId: campaign.id,
    since: range.since,
    until: range.until,
    grain: "period" as const,
    breakdown: "none" as const,
  };
  const validRange =
    range.since <= range.until &&
    Date.parse(range.until) - Date.parse(range.since) <= 93 * 86400000;
  const analytics = useQuery({
    queryKey: [...queryKey, "performance", range.since, range.until, showFinancial],
    meta: { marketingSpend: showFinancial },
    enabled: Boolean(inventory.data) && validRange,
    queryFn: async ({ signal }) => {
      const load = async (level: "ad" | "adset") => {
        const snapshot = await read({
          signal,
          data: { ...scope, omitSpend: !showFinancial, level, page: 1, pageSize: 100 },
        });
        const rows = [...snapshot.rows];
        for (let page = 2; rows.length < snapshot.total && page <= 100; page++) {
          const next = await read({
            signal,
            data: { ...scope, omitSpend: !showFinancial, level, page, pageSize: 100 },
          });
          if (
            next.snapshotJobId !== snapshot.snapshotJobId ||
            next.financialVisible !== snapshot.financialVisible ||
            next.total !== snapshot.total ||
            !next.rows.length
          )
            throw new Error("O retrato mudou durante a consulta.");
          rows.push(...next.rows);
        }
        if (
          rows.length !== snapshot.total ||
          new Set(rows.map((row) => row.entityId)).size !== rows.length
        )
          throw new Error("A coleta retornou um retrato incompleto.");
        return { ...snapshot, rows };
      };
      const [ad, adset] = await Promise.all([load("ad"), load("adset")]);
      if (ad.financialVisible !== adset.financialVisible)
        throw new Error("A permissão mudou durante a consulta.");
      return { ad, adset };
    },
    refetchInterval: (query) =>
      [query.state.data?.ad.job, query.state.data?.adset.job].some(
        (job) => job && ["queued", "submitting", "polling", "collecting"].includes(job.status),
      )
        ? 60_000
        : false,
    staleTime: 60_000,
    retry: false,
  });
  const [adset, setAdset] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<Sort>("name");
  const [kind, setKind] = useState<"leads" | "conversations">("leads");
  const [target, setTarget] = useState<AdRow | null>(null);
  const [preview, setPreview] = useState<AdRow | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<Record<string, boolean>>({});
  const [reports, setReports] = useState(false);
  const attempted = useRef(new Set<string>());
  const canCollect = permissions.can("manage_manual", campaign.imobiliaria);
  const canPause =
    permissions.can("set_delivery", campaign.imobiliaria) && inventory.data?.hasWriteScope;
  const refresh = () => void qc.invalidateQueries({ queryKey });
  const { mutate: collect, isPending: collecting } = useMutation({
    mutationFn: async (levels: Array<"ad" | "adset">) => {
      const states = await Promise.allSettled(
        levels.map((level) => enqueue({ data: { ...scope, level } })),
      );
      if (states.some((state) => state.status === "rejected")) throw new Error("Falha ao agendar.");
    },
    onSuccess: refresh,
    onError: () => {
      refresh();
      toast.error("Não foi possível colocar toda a coleta na fila.");
    },
  });
  useEffect(() => {
    if (!canCollect || !analytics.data || !validRange) return;
    const key = [campaign.id, range.since, range.until].join(":");
    const levels = (["ad", "adset"] as const).filter((level) => {
      const snapshot = analytics.data?.[level];
      return (
        !snapshot?.job ||
        (snapshot.job.status === "completed" &&
          snapshot.rows.some((row) => !Object.hasOwn(row, "conversations")))
      );
    });
    if (!levels.length || attempted.current.has(key)) return;
    attempted.current.add(key);
    collect(levels);
  }, [analytics.data, canCollect, campaign.id, range.since, range.until, validRange, collect]);
  const control = useMutation({
    mutationFn: ({ ad, reconcile }: { ad: AdRow; reconcile: boolean }) =>
      pause({
        data: {
          campaignId: campaign.id,
          adId: ad.id,
          adsetId: ad.adsetId,
          revision: ad.revision,
          reconcile,
        },
      }),
    onSuccess: ({ state }, { ad }) => {
      setTarget(null);
      setUnconfirmed((current) => ({ ...current, [ad.id]: state === "uncertain" }));
      if (state === "paused") toast.success("Pausa confirmada na Meta.");
      if (state === "changed") toast("O anúncio mudou. Confira o status atualizado.");
      if (state === "uncertain") toast("A Meta ainda não confirmou a pausa.");
      if (state === "failed")
        toast.error("A Meta recusou a pausa. Confira as permissões e o anúncio.");
      refresh();
    },
    onError: () => toast.error("Não foi possível consultar a operação de pausa."),
  });
  const rows = new Map(analytics.data?.ad.rows.map((row) => [row.entityId, row]));
  const setRows = new Map(analytics.data?.adset.rows.map((row) => [row.entityId, row]));
  const currency = analytics.data?.ad.currency ?? analytics.data?.adset.currency;
  const financial = showFinancial && analytics.data?.ad.financialVisible === true;
  const ads = (inventory.data?.ads ?? []).filter((ad) => !adset || ad.adsetId === adset);
  const score = (ad: AdRow) => {
    const row = rows.get(ad.id);
    if (sort === "spend") return financial ? row?.spend : null;
    if (sort === "results") return result(row, kind);
    return financial ? googleRatio(row?.spend ?? null, result(row, kind)) : null;
  };
  ads.sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name, "pt-BR");
    const left = score(a),
      right = score(b);
    if (left == null || right == null) return Number(left == null) - Number(right == null);
    return sort === "cost" ? Number(left) - Number(right) : Number(right) - Number(left);
  });
  const pages = Math.max(1, Math.ceil(ads.length / 15));
  const currentPage = Math.min(page, pages);
  const visible = ads.slice((currentPage - 1) * 15, currentPage * 15);
  const adSnapshot = analytics.data?.ad;
  const job = adSnapshot?.job;
  const coverage = !validRange
    ? "Selecione até 94 dias para comparar anúncios."
    : job && job.status !== "completed"
      ? availability[job.status] || "Coleta em andamento"
      : adSnapshot?.snapshotJobId
        ? adSnapshot.total
          ? "Resultados do período"
          : "Consulta concluída sem entrega"
        : "Aguardando coleta do período";
  if (session?.perfil === "meta_reviewer")
    return (
      <CampaignHierarchyInsights
        key={String(showFinancial)}
        showFinancial={showFinancial}
        campaignId={campaign.id}
        range={range}
      />
    );
  return (
    <section
      className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5"
      aria-label="Conjuntos e anúncios da Meta"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold">Conjuntos e anúncios</h2>
          <p className="mt-1 text-sm text-muted-foreground" role="status">
            {coverage}
          </p>
        </div>
        {canCollect && validRange && (
          <Button
            size="sm"
            variant="outline"
            disabled={
              collecting ||
              Boolean(job && ["queued", "submitting", "polling", "collecting"].includes(job.status))
            }
            onClick={() => collect(["ad", "adset"])}
          >
            <RefreshCw size={15} /> Solicitar coleta
          </Button>
        )}
      </header>
      {inventory.isLoading && <p role="status">Consultando os anúncios vinculados…</p>}
      {(inventory.isError || analytics.isError) && (
        <div className="flex flex-wrap items-center gap-2" role="alert">
          <p className="text-sm">Parte dos dados da Meta está indisponível.</p>
          <Button size="sm" variant="outline" onClick={refresh}>
            Tentar novamente
          </Button>
        </div>
      )}
      {inventory.data && (
        <div className="marketing-inventory-layout">
          <nav className="marketing-inventory-rail" aria-label="Conjuntos de anúncios">
            <Button
              size="sm"
              variant={!adset ? "secondary" : "ghost"}
              aria-pressed={!adset}
              onClick={() => {
                setAdset("");
                setPage(1);
              }}
            >
              Todos os conjuntos
            </Button>
            {inventory.data.adsets.map((set) => {
              const stats = setRows.get(set.id);
              return (
                <button
                  type="button"
                  key={set.id}
                  aria-pressed={adset === set.id}
                  className="rounded-lg border px-3 py-2 text-left text-sm aria-pressed:border-primary aria-pressed:bg-primary/10"
                  onClick={() => {
                    setAdset(set.id);
                    setPage(1);
                  }}
                >
                  <span className="block font-medium">{set.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {statuses[set.delivery ?? set.status ?? ""] ??
                      set.delivery ??
                      "Status indisponível"}
                    {financial && stats?.spend != null
                      ? ` · ${googleMetricValue(stats.spend, currency, true)}`
                      : ""}
                  </span>
                </button>
              );
            })}
          </nav>
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label className="flex items-center gap-2">
                <ArrowDownUp aria-hidden="true" size={15} /> Ordenar
                <select
                  className="min-h-10 rounded-lg border bg-background px-2"
                  value={sort}
                  onChange={(event) => {
                    setSort(event.target.value as Sort);
                    setPage(1);
                  }}
                >
                  <option value="name">Nome</option>
                  {financial && <option value="spend">Gasto</option>}
                  <option value="results">Volume de resultados</option>
                  {financial && <option value="cost">Menor custo por resultado</option>}
                </select>
              </label>
              <label className="flex items-center gap-2">
                Resultado
                <select
                  className="min-h-10 rounded-lg border bg-background px-2"
                  value={kind}
                  onChange={(event) => {
                    setKind(event.target.value as typeof kind);
                    setPage(1);
                  }}
                >
                  <option value="leads">Leads</option>
                  <option value="conversations">Conversas iniciadas</option>
                </select>
              </label>
            </div>
            {visible.length ? (
              <div
                className="overflow-x-auto rounded-xl border"
                role="region"
                aria-label="Desempenho de cada anúncio"
                tabIndex={0}
              >
                <table className="w-full min-w-[52rem] text-left text-sm">
                  <thead className="bg-muted/45 text-xs text-muted-foreground">
                    <tr>
                      {[
                        "Anúncio e criativo",
                        "Status",
                        ...(financial ? ["Gasto no período"] : []),
                        "Alcance",
                        "Impressões",
                        "Cliques",
                        "Leads",
                        "Conversas",
                        ...(financial ? ["Custo por resultado"] : []),
                        "Ações",
                      ].map((label) => (
                        <th scope="col" key={label} className="px-3 py-3 font-semibold">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((ad) => {
                      const row = rows.get(ad.id);
                      const value = (metric?: string | null) => googleMetricValue(metric ?? null);
                      return (
                        <tr key={ad.id} className="border-t hover:bg-muted/20">
                          <th scope="row" className="min-w-56 px-3 py-3 font-medium">
                            <button
                              type="button"
                              className="flex items-center gap-2 text-left"
                              onClick={() => setPreview(ad)}
                            >
                              <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
                                {ad.thumbnail ? (
                                  <img
                                    src={ad.thumbnail}
                                    referrerPolicy="no-referrer"
                                    loading="lazy"
                                    alt=""
                                    className="size-full object-cover"
                                  />
                                ) : (
                                  <ImageIcon aria-hidden="true" size={17} />
                                )}
                              </span>
                              <span>{ad.name}</span>
                            </button>
                          </th>
                          <td className="px-3 py-3">
                            {statuses[ad.status ?? ""] ?? ad.status ?? "—"}
                            {ad.delivery && ad.delivery !== ad.status && (
                              <span className="block text-xs text-muted-foreground">
                                {statuses[ad.delivery] ?? ad.delivery}
                              </span>
                            )}
                          </td>
                          {financial && (
                            <td className="px-3 py-3">
                              {googleMetricValue(row?.spend ?? null, currency, true)}
                            </td>
                          )}
                          {[
                            row?.reach,
                            row?.impressions,
                            row?.clicks,
                            row?.leads,
                            row?.conversations,
                          ].map((metric, index) => (
                            <td key={index} className="px-3 py-3 tabular-nums">
                              {value(metric)}
                            </td>
                          ))}
                          {financial && (
                            <td className="px-3 py-3">
                              {googleMetricValue(
                                googleRatio(row?.spend ?? null, result(row, kind)),
                                currency,
                                true,
                              )}
                            </td>
                          )}
                          <td className="px-3 py-3">
                            {canPause &&
                              (unconfirmed[ad.id] || ad.pausePending ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={control.isPending}
                                  onClick={() => control.mutate({ ad, reconcile: true })}
                                >
                                  Conferir pausa
                                </Button>
                              ) : (
                                ad.status === "ACTIVE" && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    aria-label={`Pausar ${ad.name}`}
                                    onClick={() => setTarget(ad)}
                                  >
                                    <Pause size={15} /> Pausar
                                  </Button>
                                )
                              ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-lg border p-4 text-sm text-muted-foreground">
                Nenhum anúncio neste conjunto.
              </p>
            )}
            {pages > 1 && (
              <div className="flex items-center justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage === 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Anterior
                </Button>
                <span className="text-sm">
                  {currentPage} de {pages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage === pages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Próxima
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
      <Button variant="ghost" onClick={() => setReports(!reports)} aria-expanded={reports}>
        Relatórios por nível
      </Button>
      {reports && (
        <CampaignHierarchyInsights
          key={String(showFinancial)}
          showFinancial={showFinancial}
          campaignId={campaign.id}
          range={range}
        />
      )}
      <AlertDialog
        open={Boolean(target)}
        onOpenChange={(open) => {
          if (!open && !control.isPending) setTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>Pausar anúncio na Meta</AlertDialogTitle>
          <AlertDialogDescription>
            {target?.name} · {campaign.imobiliaria} · conta {inventory.data?.account}. A Meta
            interromperá a veiculação deste anúncio.
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={control.isPending}>Cancelar</AlertDialogCancel>
            <Button
              disabled={!target || control.isPending}
              onClick={() => target && control.mutate({ ad: target, reconcile: false })}
            >
              {control.isPending ? "Confirmando na Meta…" : "Pausar anúncio"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={Boolean(preview)}
        onOpenChange={(open) => {
          if (!open) setPreview(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>{preview?.name}</AlertDialogTitle>
          <AlertDialogDescription>
            {preview?.creativeName || "Criativo do anúncio"}
          </AlertDialogDescription>
          {preview?.image || preview?.thumbnail ? (
            <img
              src={preview.image || preview.thumbnail || undefined}
              alt="Prévia do criativo"
              referrerPolicy="no-referrer"
              className="max-h-[60vh] w-full rounded-lg object-contain"
            />
          ) : (
            <p>Prévia indisponível para este anúncio.</p>
          )}
          {preview?.creativeTitle && <p className="font-medium">{preview.creativeTitle}</p>}
          {preview?.creativeBody && (
            <p className="max-h-32 overflow-y-auto whitespace-pre-wrap text-sm">
              {preview.creativeBody}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Fechar</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
