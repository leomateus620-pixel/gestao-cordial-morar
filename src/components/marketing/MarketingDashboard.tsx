import { Wallet } from "lucide-react";
import { AdBillingWallet } from "./AdBillingWallet";
import "./marketing-workspace.css";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  FileText,
  Megaphone,
  LayoutDashboard,
  Users,
  MoreHorizontal,
  X,
  Upload,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";
import { CampaignCreateDrawer } from "@/components/marketing/CampaignCreateDrawer";
import { CampaignDetailsDrawer } from "@/components/marketing/CampaignDetailsDrawer";
import { MarketingEmptyState } from "@/components/marketing/MarketingEmptyState";
import { CreateAdAction } from "./CreateAdAction";
import { MarketingSkeleton } from "@/components/marketing/MarketingSkeleton";
import { GoogleDraftShelf } from "./GoogleDraftShelf";
import type { GoogleStoredDraft } from "@/lib/ads/google-drafts.model";
import { GoogleAdWorkspace } from "./GoogleAdWorkspace";
import { GoogleMarketingSection } from "@/components/marketing/GoogleMarketingSection";
import { CampaignGallery } from "./MarketingAdsPanels";
import { ResultAnalysis } from "./ResultAnalysis";
import type { Investigation } from "./ResultTrend";
import { SelectionIndicator } from "../operacao/SelectionIndicator";
import { MarketingPeriodControl } from "./MarketingPeriodControl";
import { MarketingSearchSelect } from "./MarketingSearchSelect";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  changeMarketingQuery,
  marketingSearchSchema,
  type MarketingDashboardQuery,
} from "@/lib/marketing/query-state";
export type { MarketingDashboardQuery } from "@/lib/marketing/query-state";
import { Button } from "@/components/ui/button";
import { useAds } from "@/hooks/useAds";
import { useGoogleMarketing } from "@/hooks/useGoogleMarketing";
import { requestCordialCampaignPeriod } from "@/lib/ads/ads.functions";
import { useSession } from "@/lib/auth-mock";
import { isAdminUser } from "@/lib/access-control";
import { useMarketingActions } from "@/hooks/useMarketingActions";
import { cn } from "@/lib/utils";
import { normalizeMarketingCampaigns } from "@/services/marketing";
import { campaignStats } from "@/services/marketing-insights";
import type { CampaignPage } from "@/lib/marketing/marketing.functions";
import type { MarketingAgencyId, MarketingCampaign } from "@/types/marketing";
const MetaLeadsInbox = lazy(() =>
  import("./MetaLeadsInbox").then((module) => ({ default: module.MetaLeadsInbox })),
);
const MarketingReportsSection = lazy(() =>
  import("./MarketingReportsSection").then((module) => ({
    default: module.MarketingReportsSection,
  })),
);
const MetaAdWorkspace = lazy(() =>
  import("./MetaAdWorkspace").then((module) => ({ default: module.MetaAdWorkspace })),
);
type Props = {
  campaigns: MarketingCampaign[];
  agency: MarketingAgencyId | "todas";
  isLoading?: boolean;
  isError?: boolean;
  isRefreshing?: boolean;
  errorMessage?: string;
  canViewFinancialInsights?: boolean;
  query?: MarketingDashboardQuery;
  onQueryChange?: (query: MarketingDashboardQuery) => void;
  total?: number;
  pageSize?: number;
  analytics?: CampaignPage["analytics"];
  order?: CampaignPage["order"];
  ranges: { current: { since: string; until: string }; previous: { since: string; until: string } };
};
const MarketingCampaignImport = lazy(() =>
  import("./MarketingCampaignImport").then((module) => ({
    default: module.MarketingCampaignImport,
  })),
);
export function MarketingDashboard({
  campaigns,
  agency,
  isLoading = false,
  isError = false,
  isRefreshing = false,
  errorMessage,
  canViewFinancialInsights = true,
  query,
  onQueryChange,
  total,
  pageSize = 25,
  analytics,
  order,
  ranges: requestedRanges,
}: Props) {
  const session = useSession(),
    admin = isAdminUser(session);
  const [localQuery, setLocalQuery] = useState<MarketingDashboardQuery>(() =>
    marketingSearchSchema.parse({}),
  );
  const filters = query ?? localQuery;
  const tab = filters.area;
  const actions = useMarketingActions();
  const googleData = useGoogleMarketing(
    agency,
    filters,
    requestedRanges.current,
    canViewFinancialInsights,
    filters.platform === "google" && tab !== "wallet" && actions.isSuccess,
  );
  const google = filters.platform === "google";
  const analysis = google ? googleData.query.data?.analytics : analytics;
  const ranges = analysis
    ? {
        current: analysis.current.range,
        previous: analysis.previous?.range ?? requestedRanges.previous,
      }
    : requestedRanges;
  const [investigation, setInvestigation] = useState<{
    filters: MarketingDashboardQuery;
    point: Investigation;
  }>();
  const sameContext =
    investigation &&
    investigation.filters.agency === agency &&
    (investigation.point.source ?? investigation.filters.platform) === filters.platform &&
    investigation.filters.accountId === filters.accountId;
  const [restore, setRestore] = useState<Investigation>();

  const canOperate = actions.can("manage_manual", agency);
  const walletAgencies = (["cordial", "morar"] as const).filter((brand) =>
    actions.can("read_ad_billing", brand),
  );
  const walletVisible =
    agency === "todas" ? walletAgencies.length > 0 : walletAgencies.includes(agency);
  const qc = useQueryClient();
  const requestPeriod = useServerFn(requestCordialCampaignPeriod);
  const periodPlatform = filters.platform === "google" ? "google" : "meta";
  const supportsSync =
    !filters.history &&
    Date.parse(ranges.current.until) - Date.parse(ranges.current.since) <= 93 * 86400000;
  const queuePeriod =
    supportsSync &&
    agency === "cordial" &&
    (tab === "overview" || tab === "campaigns") &&
    (!filters.platform || filters.platform === "meta" || filters.platform === "google") &&
    actions.can("manage_manual", "cordial");
  useQuery({
    queryKey: [
      "marketing",
      "cordial-coverage-request",
      session?.id,
      periodPlatform,
      filters.accountId,
      ranges.current,
    ],
    enabled: queuePeriod,
    queryFn: async () => {
      const queued = await requestPeriod({
        data: {
          platform: periodPlatform,
          accountId: filters.accountId?.replace(/^act_/, "") || null,
          range: ranges.current,
        },
      });
      if (queued > 0) {
        void qc.invalidateQueries({ queryKey: ["marketing", "campaigns"] });
        void qc.invalidateQueries({ queryKey: ["marketing", "google-overview"] });
      }
      return queued;
    },
    staleTime: 60 * 60_000,
    refetchInterval: 60 * 60_000,
    retry: false,
  });
  const canCreateMeta = (["cordial", "morar"] as const).some(
    (brand) =>
      (agency === "todas" || agency === brand) &&
      actions.can("create_draft", brand) &&
      actions.can("read_ad_budget", brand),
  );
  const canCreateGoogle = (["cordial", "morar"] as const).some(
    (brand) =>
      (agency === "todas" || agency === brand) && actions.can("google_manage_campaigns", brand),
  );
  const [googleWizardOpen, setGoogleWizardOpen] = useState(false);
  const googleDraftTrigger = useRef<HTMLElement | null>(null);
  const [googleResume, setGoogleResume] = useState<GoogleStoredDraft>();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [contextToolbarTarget, setContextToolbarTarget] = useState<HTMLDivElement | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const scopeButtonRef = useRef<HTMLButtonElement>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const wizardButtonRef = useRef<HTMLButtonElement>(null);
  const [newDraftKey, setNewDraftKey] = useState(0);
  function change(patch: Partial<MarketingDashboardQuery>) {
    if (patch.area || patch.platform || patch.agency || patch.since || patch.history)
      setRestore(undefined);
    const next = changeMarketingQuery(filters, patch);
    setLocalQuery(next);
    onQueryChange?.(next);
  }
  function inspect(point: Investigation) {
    setInvestigation({ filters: { ...filters, agency }, point });
    change({
      area: "campaigns",
      platform: point.source ?? filters.platform,
      accountId: filters.accountId,
      status: filters.status,
      since: point.since,
      until: point.until,
      history: undefined,
      observed: "yes",
      page: 1,
    });
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>("[data-marketing-header]")
        ?.scrollIntoView({ block: "nearest" }),
    );
  }
  function returnToTrend() {
    if (!investigation || !sameContext) return;
    setRestore(investigation.point);
    setLocalQuery(investigation.filters);
    onQueryChange?.(investigation.filters);
    setInvestigation(undefined);
  }
  const manualButtonRef = useRef<HTMLButtonElement | null>(null);
  const createReturnFocus = useRef<HTMLElement | null>(null);
  const detailsReturnFocus = useRef<HTMLElement | null>(null);
  const detailsOpenRef = useRef(false);
  function restoreFocus(trigger: HTMLElement | null) {
    const target =
      trigger?.isConnected && trigger.getClientRects().length > 0
        ? trigger
        : manualButtonRef.current;
    target?.focus({ preventScroll: true });
  }
  const [selectedId, setSelectedId] = useState<string | null>(null),
    [createOpen, setCreateOpen] = useState(false),
    [createdCampaign, setCreatedCampaign] = useState<MarketingCampaign | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null),
    [syncingAll, setSyncingAll] = useState(false);
  const all = useMemo(() => normalizeMarketingCampaigns(campaigns), [campaigns]);
  const ids = useMemo(
    () =>
      all
        .filter((c) => c.externalCampaignId)
        .map((c) => c.id)
        .sort(),
    [all],
  );
  const ads = useAds(ids, agency);
  const accountOptions = new Map<string, string>();
  for (const account of googleData.query.data?.accounts ?? []) {
    if (!google || (agency !== "todas" && account.agency !== agency)) continue;
    const label = `${account.name || account.id} · ${account.agency}`;
    accountOptions.set(
      account.id,
      accountOptions.has(account.id) ? `${accountOptions.get(account.id)} / ${label}` : label,
    );
  }
  for (const connection of ads.connections) {
    if (
      connection.accountId &&
      (agency === "todas" || connection.imobiliaria === agency) &&
      !accountOptions.has(connection.accountId.replace(/^act_/, "")) &&
      (!filters.platform || connection.platform === filters.platform)
    )
      accountOptions.set(
        connection.accountId.replace(/^act_/, ""),
        `${connection.accountLabel || connection.accountId} · ${connection.imobiliaria || "Conta vinculada"}`,
      );
  }
  for (const source of analysis?.current.sources ?? []) {
    const id = source.account?.replace(/^act_/, "");
    if (id && !accountOptions.has(id)) accountOptions.set(id, `${source.agency} · Conta ${id}`);
  }
  for (const campaign of all) {
    const id = campaign.externalAccountId?.replace(/^act_/, "");
    if (
      id &&
      !accountOptions.has(id) &&
      (!filters.platform || campaign.platform === filters.platform)
    )
      accountOptions.set(id, `${campaign.imobiliaria} · Conta ${id}`);
  }
  const timeZone = "America/Sao_Paulo";
  const currentRange = ranges.current;
  const stats = useMemo(
    () => all.map((c) => campaignStats(c, filters.competence, currentRange)),
    [all, filters.competence, currentRange],
  );
  const selected =
    all.find((c) => c.id === selectedId) ??
    (createdCampaign?.id === selectedId ? createdCampaign : null);
  useEffect(() => {
    setCreatedCampaign(null);
    detailsOpenRef.current = false;
    setSelectedId(null);
  }, [agency, filters.accountId, filters.platform, session?.id, session?.perfil]);
  const activeJobs = ads.jobs.filter((j: { status: string }) =>
    ["queued", "running"].includes(j.status),
  );
  const lastSynced = analysis?.current.lastSync;
  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get("ads");
    if (status === "conectado")
      toast.success("Credencial conectada. Confira as capacidades em Integrações.");
    else if (status && status !== "cancelado")
      toast.error("A conexão precisa de revisão em Integrações.");
  }, []);
  async function syncOne(id: string) {
    setSyncingId(id);
    try {
      const r = await ads.syncCampaign({ id, range: ranges.current });
      if (r.ok) toast.success("Sincronização agendada no servidor.");
      else toast.error(r.message);
    } catch {
      toast.error("Não foi possível agendar a sincronização.");
    } finally {
      setSyncingId(null);
    }
  }
  async function syncAll() {
    if (!ids.length) {
      toast("Importe uma campanha para sincronizar seus dados.");
      return;
    }
    setSyncingAll(true);
    const results = await Promise.allSettled(
      ids.map((id) => ads.syncCampaign({ id, range: ranges.current })),
    );
    const success = results.filter((r) => r.status === "fulfilled" && r.value.ok).length;
    setSyncingAll(false);
    toast(
      success === ids.length
        ? `${success} campanha(s) na fila do servidor.`
        : `${success}/${ids.length} agendadas. Revise as conexões com falha.`,
    );
  }
  const campaignArea = tab === "overview" || tab === "campaigns";
  const scopeControls = (
    <div className="mkt-filters">
      <h3>Conta de anúncios</h3>
      {accountOptions.size > 1 || filters.accountId ? (
        <MarketingSearchSelect
          label="Conta de anúncios"
          value={filters.accountId}
          placeholder="Todas as contas"
          options={[
            { value: "", label: "Todas as contas" },
            ...[...accountOptions].map(([value, label]) => ({ value, label })),
          ]}
          onValueChange={(accountId) => change({ accountId })}
          className="w-full"
        />
      ) : (
        <p>{[...accountOptions.values()][0] ?? "Sem conta identificada neste recorte"}</p>
      )}
      {(campaignArea || tab === "reports") && (
        <>
          <h3>Status da campanha</h3>
          <Select
            value={filters.status || "all"}
            onValueChange={(status) => change({ status: status === "all" ? "" : status })}
          >
            <SelectTrigger
              aria-label={
                filters.platform === "google"
                  ? "Status registrado da campanha"
                  : "Status da campanha"
              }
              className="h-11 w-auto min-w-36 gap-2 rounded-xl bg-card text-sm sm:h-10"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {filters.platform === "google" ? "Status registrado: todos" : "Status: todos"}
              </SelectItem>
              {[
                "Ativa",
                "Planejada",
                "Pausada",
                "Encerrada",
                "Em análise",
                "Com baixo desempenho",
                ...(filters.platform === "google" ? ["Não identificado"] : []),
              ].map((value) => (
                <SelectItem key={value} value={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {filters.platform !== "google" && (
            <>
              <h3>Ordenar todas as campanhas</h3>
              <Select
                value={filters.sort}
                onValueChange={(sort) => change({ sort: sort as MarketingDashboardQuery["sort"] })}
              >
                <SelectTrigger aria-label="Ordenação das campanhas">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="leads">Mais leads</SelectItem>
                  <SelectItem value="clicks">Mais cliques</SelectItem>
                  {canViewFinancialInsights && analysis?.current.totals.currency && (
                    <SelectItem value="spend">Maior investimento</SelectItem>
                  )}
                  <SelectItem value="name">Nome</SelectItem>
                  <SelectItem value="updated">Atualização mais recente</SelectItem>
                </SelectContent>
              </Select>
            </>
          )}
        </>
      )}
      {(filters.accountId || filters.search || filters.status || filters.observed) && (
        <Button
          variant="outline"
          onClick={() => change({ search: "", accountId: "", status: "", observed: undefined })}
        >
          Limpar filtros
        </Button>
      )}
    </div>
  );
  const navigation = (
    <nav aria-label="Áreas do marketing" className="op-segments marketing-segments">
      <SelectionIndicator value={tab === "wallet" && !walletVisible ? "" : tab} />
      {(
        [
          ["overview", "Visão geral", LayoutDashboard],
          ["campaigns", "Campanhas", Megaphone],
          ["leads", "Leads", Users],
          ["reports", "Relatórios", FileText],
          ...(walletVisible ? [["wallet", "Carteira", Wallet] as const] : []),
        ] as const
      ).map(([value, label, Icon]) => (
        <button
          key={value}
          type="button"
          aria-current={tab === value ? "page" : undefined}
          onClick={() =>
            change({
              area: value,
              googleCampaignId: "",
              ...(value === "overview" ? { page: 1 } : {}),
            })
          }
        >
          <Icon className="size-4 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
      {actions.isPending && !walletVisible && (
        <span className="mkt-access-pending" aria-hidden="true">
          <span className="op-skeleton" />
        </span>
      )}
    </nav>
  );
  return (
    <>
      <div className="marketing-workspace mx-auto w-full max-w-[96rem]">
        <header data-marketing-header className="marketing-masthead">
          <div className="mkt-title-row">
            <h1 className="marketing-title font-display">Marketing</h1>
            {tab !== "wallet" && (
              <div className="mkt-dates">
                <MarketingPeriodControl
                  query={filters}
                  ranges={ranges}
                  onChange={change}
                  timeZone={timeZone}
                />
              </div>
            )}
            <div className="mkt-create">
              <CreateAdAction
                anchor={wizardButtonRef}
                meta={
                  tab === "campaigns" &&
                  canCreateMeta &&
                  (!filters.platform || filters.platform === "meta")
                }
                google={
                  campaignArea &&
                  canCreateGoogle &&
                  (filters.platform === "google" || (!filters.platform && tab === "campaigns"))
                }
                onOpen={(platform) => {
                  if (platform === "meta") {
                    setNewDraftKey((key) => key + 1);
                    setWizardOpen(true);
                  } else {
                    setGoogleResume(undefined);
                    googleDraftTrigger.current = null;
                    setGoogleWizardOpen(true);
                  }
                }}
              />
            </div>
            <div className="mkt-tools">
              {tab !== "wallet" && (
                <Button
                  variant="outline"
                  ref={scopeButtonRef}
                  aria-label="Opções de Marketing"
                  className="h-11 rounded-xl"
                  onClick={() => setFiltersOpen(true)}
                >
                  <SlidersHorizontal className="size-4" />
                  <span>Opções</span>
                </Button>
              )}
              {campaignArea && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 rounded-xl sm:size-10"
                  aria-label="Reconsultar campanhas salvas"
                  title={
                    filters.platform === "google"
                      ? "Reconsultar dados Google"
                      : lastSynced
                        ? `Reconsultar dados salvos. Última sincronização: ${new Date(lastSynced).toLocaleString("pt-BR")}`
                        : "Reconsultar dados salvos. Sem sincronização concluída."
                  }
                  disabled={filters.platform !== "google" && isRefreshing}
                  onClick={() =>
                    void qc.invalidateQueries({
                      queryKey: [
                        "marketing",
                        filters.platform === "google" ? "google-overview" : "campaigns",
                      ],
                    })
                  }
                >
                  <RefreshCw
                    className={cn(
                      "size-4",
                      isRefreshing && "animate-spin motion-reduce:animate-none",
                    )}
                  />
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    ref={manualButtonRef}
                    variant="ghost"
                    size="icon"
                    className="size-11 rounded-xl sm:size-10"
                    aria-label="Mais ações de Marketing"
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="op-surface max-w-[calc(100vw-2rem)]">
                  <DropdownMenuLabel>Ações de Marketing</DropdownMenuLabel>
                  {campaignArea && canOperate && filters.platform !== "google" && (
                    <DropdownMenuItem
                      disabled={!supportsSync || syncingAll || activeJobs.length > 0 || !ids.length}
                      onSelect={() => void syncAll()}
                    >
                      <RefreshCw className="size-4" />
                      {!supportsSync
                        ? "Sincronização disponível em períodos de até 94 dias"
                        : activeJobs.length
                          ? `${activeJobs.length} sincronizações na fila`
                          : `Sincronizar ${ids.length} campanhas desta página`}
                    </DropdownMenuItem>
                  )}
                  {campaignArea && canOperate && filters.platform !== "google" && (
                    <DropdownMenuItem onSelect={() => setImportOpen(true)}>
                      <Upload className="size-4" />
                      Importar campanhas existentes
                    </DropdownMenuItem>
                  )}
                  {tab === "campaigns" && canOperate && (
                    <DropdownMenuItem
                      onSelect={() => {
                        createReturnFocus.current = manualButtonRef.current;
                        setCreateOpen(true);
                      }}
                    >
                      <Plus className="size-4" />
                      Registrar campanha manual
                    </DropdownMenuItem>
                  )}
                  {admin && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild>
                        <a href="/integracoes">
                          <Settings2 className="size-4" />
                          Configurações · Integrações
                        </a>
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="max-w-72 whitespace-normal text-xs font-normal text-foreground/70">
                    {lastSynced
                      ? `Última sincronização: ${new Date(lastSynced).toLocaleString("pt-BR")}`
                      : "Ainda sem sincronização concluída"}
                  </DropdownMenuLabel>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          {navigation}
          <div
            ref={setContextToolbarTarget}
            className="empty:hidden"
            data-marketing-context-toolbar
          />
          {filters.observed && campaignArea && (
            <div className="mkt-drill">
              <span>Somente campanhas com observação no intervalo</span>
              {sameContext && (
                <button className="result-link" onClick={returnToTrend}>
                  <ChevronLeft size={16} />
                  Voltar ao gráfico
                </button>
              )}
              <button className="result-link" onClick={() => change({ observed: undefined })}>
                Todas no período
              </button>
            </div>
          )}
          {tab !== "wallet" &&
            (filters.accountId ||
              ((campaignArea || tab === "reports") && (filters.search || filters.status))) && (
              <div className="flex flex-wrap gap-2" aria-label="Filtros de campanhas ativos">
                {(
                  [
                    ["search", tab === "leads" ? "" : filters.search],
                    ["status", tab === "leads" ? "" : filters.status],
                    [
                      "accountId",
                      filters.accountId
                        ? (accountOptions.get(filters.accountId) ?? "Conta " + filters.accountId)
                        : "",
                    ],
                  ] as const
                )
                  .filter(([, value]) => value)
                  .map(([key, value]) => (
                    <Button
                      key={key}
                      variant="secondary"
                      size="sm"
                      className="h-auto min-h-8 max-w-full gap-2 rounded-lg py-1 text-xs"
                      onClick={() => change({ [key]: "" })}
                      aria-label={`Remover filtro ${key === "search" ? "busca" : key === "accountId" ? "conta" : "status"}: ${value}`}
                    >
                      <span className="min-w-0 truncate">
                        {key === "search" ? `Busca: ${value}` : value}
                      </span>
                      <X className="size-3 shrink-0" />
                    </Button>
                  ))}
              </div>
            )}
          {activeJobs.length > 0 && campaignArea && filters.platform !== "google" && (
            <p role="status" className="text-xs text-primary">
              {activeJobs.length} sincronização(ões) na fila. Os dados serão atualizados ao
              concluir.
            </p>
          )}
        </header>
        {tab === "campaigns" &&
          canCreateGoogle &&
          (!filters.platform || filters.platform === "google") && (
            <GoogleDraftShelf
              agency={agency}
              accountId={filters.platform === "google" ? filters.accountId : undefined}
              onOpen={(draft, trigger) => {
                googleDraftTrigger.current = trigger;
                setGoogleResume(draft);
                setGoogleWizardOpen(true);
              }}
            />
          )}
        {googleWizardOpen && canCreateGoogle && (
          <GoogleAdWorkspace
            initial={googleResume}
            agency={agency}
            accountId={filters.platform === "google" ? filters.accountId : undefined}
            onClose={() => {
              setGoogleWizardOpen(false);
              requestAnimationFrame(() =>
                (googleDraftTrigger.current?.isConnected
                  ? googleDraftTrigger.current
                  : wizardButtonRef.current
                )?.focus({ preventScroll: true }),
              );
            }}
            onLinked={(id) =>
              change({
                platform: "google",
                area: "campaigns",
                googleCampaignId: id,
                status: "",
                search: "",
                page: 1,
              })
            }
          />
        )}
        <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
          <SheetContent
            className="op-surface w-full max-w-sm overflow-y-auto bg-card p-5"
            closeLabel="Fechar filtros"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              scopeButtonRef.current?.focus({ preventScroll: true });
            }}
          >
            <SheetHeader>
              <SheetTitle>Opções de Marketing</SheetTitle>
              <SheetDescription>
                Conta de anúncios para a área selecionada. Plataforma e imobiliária são definidas no
                topo do sistema.
              </SheetDescription>
            </SheetHeader>
            <div className="mt-5 flex flex-col gap-3">{scopeControls}</div>

            <Button className="mt-5 w-full" onClick={() => setFiltersOpen(false)}>
              Concluir
            </Button>
          </SheetContent>
        </Sheet>
        <Sheet open={importOpen && canOperate} onOpenChange={setImportOpen}>
          <SheetContent
            className="w-full max-w-full overflow-y-auto bg-card sm:max-w-xl"
            closeLabel="Fechar importação"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              restoreFocus(manualButtonRef.current);
            }}
          >
            <SheetHeader>
              <SheetTitle>Importar campanhas existentes</SheetTitle>
              <SheetDescription>
                Escolha campanhas da conta vinculada para acompanhar no Gestão.
              </SheetDescription>
            </SheetHeader>
            {importOpen && canOperate && (
              <Suspense
                fallback={
                  <p className="mt-4 text-sm" role="status">
                    Carregando importação…
                  </p>
                }
              >
                <MarketingCampaignImport
                  ads={ads}
                  agency={agency}
                  range={ranges.current}
                  canConfigure={admin}
                />
              </Suspense>
            )}
          </SheetContent>
        </Sheet>
        {isRefreshing && filters.platform !== "google" && (
          <p role="status" className="text-xs text-primary">
            Consultando o recorte selecionado…
          </p>
        )}
        {(tab === "overview" || tab === "reports") &&
          analysis &&
          !filters.googleCampaignId &&
          !(google ? googleData.query.isError : isError) && (
            <ResultAnalysis
              key={[
                agency,
                filters.platform,
                filters.accountId,
                session?.id,
                canViewFinancialInsights,
              ].join("/")}
              data={analysis}
              financial={canViewFinancialInsights}
              google={google}
              comparison={filters.comparison}
              onInvestigate={inspect}
              restore={restore}
              onActive={() => change({ area: "campaigns", status: "Ativa", page: 1 })}
              report={tab === "reports"}
            />
          )}
        <Suspense fallback={<MarketingSkeleton />}>
          {actions.isPending ? (
            tab === "wallet" ? (
              <p role="status">Consultando acesso à carteira…</p>
            ) : (
              <MarketingSkeleton gallery={tab === "campaigns"} />
            )
          ) : tab === "wallet" ? (
            <AdBillingWallet
              agency={agency}
              platform={filters.platform}
              allowedAgencies={walletAgencies}
            />
          ) : tab === "leads" &&
            (filters.platform === "google" || filters.platform === "manual") ? (
            <section className="rounded-xl border bg-card p-6" aria-labelledby="lead-origin-title">
              <h2 id="lead-origin-title" className="text-lg font-semibold">
                {filters.platform === "google"
                  ? "Leads do Google Ads"
                  : "Leads de campanhas manuais"}
              </h2>
              <p className="mt-2 text-sm text-foreground/70">
                {filters.platform === "google"
                  ? "A importação de formulários Google para o CRM ainda não está disponível."
                  : "Esta origem ainda não possui uma caixa de submissões neste painel."}
              </p>
            </section>
          ) : tab === "leads" && !filters.platform && filters.accountId ? (
            <section className="rounded-xl border bg-card p-6" aria-labelledby="lead-scope-title">
              <h2 id="lead-scope-title" className="text-lg font-semibold">
                Selecione a plataforma
              </h2>
              <p className="mt-2 text-sm text-foreground/70">
                Escolha Meta Ads ou Google Ads para identificar a origem da conta antes de consultar
                leads.
              </p>
            </section>
          ) : tab === "leads" ? (
            <>
              {!filters.platform && (
                <p className="mb-3 text-sm text-foreground/70">
                  Exibindo submissões da Meta. A importação de formulários Google ainda não está
                  disponível.
                </p>
              )}
              <MetaLeadsInbox
                key={`${session?.id}:${session?.perfil}:${agency}`}
                agency={agency}
                toolbarTarget={contextToolbarTarget}
                accountId={filters.accountId}
                period={ranges.current}
                campaigns={all}
                extraFilters={{
                  search: filters.leadSearch,
                  formId: filters.leadFormId,
                  campaignId: filters.leadCampaignId,
                  brokerId: filters.leadBrokerId,
                }}
                onExtraFiltersChange={(patch) =>
                  change({
                    ...(patch.search !== undefined ? { leadSearch: patch.search } : {}),
                    ...(patch.formId !== undefined ? { leadFormId: patch.formId } : {}),
                    ...(patch.campaignId !== undefined ? { leadCampaignId: patch.campaignId } : {}),
                    ...(patch.brokerId !== undefined ? { leadBrokerId: patch.brokerId } : {}),
                  })
                }
                onClearFilters={() =>
                  change({
                    leadStatus: "",
                    leadSearch: "",
                    leadFormId: "",
                    leadCampaignId: "",
                    leadBrokerId: "",
                  })
                }
                status={filters.leadStatus}
                page={filters.leadPage}
                onFiltersChange={(patch) =>
                  change({
                    ...(patch.status !== undefined ? { leadStatus: patch.status } : {}),
                    ...(patch.page !== undefined ? { leadPage: patch.page } : {}),
                  })
                }
              />
            </>
          ) : filters.platform === "google" && tab !== "reports" ? (
            actions.isPending ? (
              <MarketingSkeleton />
            ) : (
              <GoogleMarketingSection
                agency={agency}
                filters={filters}
                range={requestedRanges.current}
                onChange={change}
                canViewFinancialInsights={canViewFinancialInsights}
              />
            )
          ) : tab === "reports" && (google ? googleData.query.isError : isError) ? (
            <div role="alert" className="rounded-xl border bg-card p-4">
              Não foi possível carregar a série. Confira o recorte e tente novamente.
              <Button
                variant="outline"
                className="ml-2 min-h-11"
                onClick={() =>
                  void qc.invalidateQueries({
                    queryKey: ["marketing", google ? "google-overview" : "campaigns"],
                  })
                }
              >
                Tentar novamente
              </Button>
            </div>
          ) : tab === "reports" &&
            !analysis &&
            (google ? googleData.query.isLoading : isLoading) ? (
            <MarketingSkeleton />
          ) : tab === "reports" && (filters.history || filters.observed) ? null : tab ===
            "reports" ? (
            <MarketingReportsSection
              showFinancial={canViewFinancialInsights}
              toolbarTarget={contextToolbarTarget}
              imobiliaria={agency}
              filters={{
                since: ranges.current.since,
                until: ranges.current.until,
                accountId: filters.accountId || undefined,
                platform: filters.platform || undefined,
                search: filters.search,
                status: filters.status,
              }}
            />
          ) : (
            <>
              {tab === "campaigns" && actions.isError && (
                <p className="text-sm text-red-800" role="alert">
                  Não foi possível verificar as autorizações para anúncios.{" "}
                  <button className="min-h-11 underline" onClick={() => void actions.refetch()}>
                    Tentar novamente
                  </button>
                </p>
              )}
              {tab === "campaigns" && canCreateMeta && (
                <MetaAdWorkspace
                  newDraftKey={newDraftKey}
                  range={ranges.current}
                  agency={agency}
                  connections={ads.connections}
                  open={wizardOpen}
                  onOpenChange={setWizardOpen}
                  onRestoreFocus={() => wizardButtonRef.current?.focus({ preventScroll: true })}
                />
              )}
              {isLoading ? (
                <MarketingSkeleton gallery={tab === "campaigns"} />
              ) : isError ? (
                <div role="alert" className="rounded-xl border border-red-200 bg-card p-4">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-red-800">
                    <AlertTriangle className="size-4" />
                    Não foi possível carregar as campanhas
                  </h2>
                  <p className="mt-2 text-sm text-foreground/65">
                    {errorMessage || "Tente consultar o período novamente."}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() =>
                      void qc.invalidateQueries({ queryKey: ["marketing", "campaigns"] })
                    }
                  >
                    Tentar novamente
                  </Button>
                </div>
              ) : (
                <>
                  {all.length ? (
                    <CampaignGallery
                      stats={stats}
                      range={ranges.current}
                      total={total ?? all.length}
                      sort={order ?? filters.sort}
                      onViewAll={
                        tab === "overview"
                          ? () => change({ area: "campaigns", page: 1 })
                          : undefined
                      }
                      showFinancial={canViewFinancialInsights}
                      syncingId={syncingId}
                      onOpen={(id, trigger) => {
                        detailsReturnFocus.current = trigger ?? manualButtonRef.current;
                        detailsOpenRef.current = true;
                        setSelectedId(id);
                      }}
                      onSync={canOperate && supportsSync ? (id) => void syncOne(id) : undefined}
                    />
                  ) : (
                    <MarketingEmptyState
                      title="Nenhuma campanha neste filtro"
                      description="Ajuste a busca ou os filtros para encontrar campanhas."
                    />
                  )}
                  {tab === "campaigns" && Boolean(total && total > pageSize) && (
                    <div className="flex items-center justify-between gap-2 text-xs text-foreground/65">
                      <span>
                        {total} campanhas · página {filters.page}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="icon"
                          className="size-11 rounded-xl"
                          aria-label="Página anterior de campanhas"
                          disabled={filters.page <= 1}
                          onClick={() => change({ page: filters.page - 1 })}
                        >
                          <ChevronLeft className="size-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          className="size-11 rounded-xl"
                          aria-label="Próxima página de campanhas"
                          disabled={filters.page * pageSize >= (total ?? 0)}
                          onClick={() => change({ page: filters.page + 1 })}
                        >
                          <ChevronRight className="size-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </Suspense>
      </div>
      <CampaignDetailsDrawer
        campaign={selected}
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) {
            detailsOpenRef.current = false;
            setSelectedId(null);
          }
        }}
        canViewFinancialInsights={canViewFinancialInsights}
        metricsRange={ranges.current}
        onRestoreFocus={() => restoreFocus(detailsReturnFocus.current)}
      />
      <CampaignCreateDrawer
        open={createOpen}
        agency={agency}
        onOpenChange={setCreateOpen}
        onRestoreFocus={() => {
          if (!detailsOpenRef.current) restoreFocus(createReturnFocus.current);
        }}
        canViewFinancialInsights={canViewFinancialInsights}
        onCreate={(c) => {
          setCreatedCampaign(c);
          detailsReturnFocus.current = createReturnFocus.current;
          detailsOpenRef.current = true;
          setSelectedId(c.id);
        }}
      />
    </>
  );
}
