import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { RequireModuleAccess } from "@/components/auth/RequireModuleAccess";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getRentalWorkspaceDraft } from "@/lib/rentals/rentals.functions";
import { Button } from "@/components/ui/button";
import {
  ClipboardCheck,
  ClipboardClock,
  FolderPen,
  ListChecks,
  Plus,
  RotateCcw,
} from "lucide-react";
import { useRentals } from "@/hooks/useRentals";
import { RentalKpiCards } from "@/components/alugueis/RentalKpiCards";
import { RentalFilters } from "@/components/alugueis/RentalFilters";
import { RentalCard } from "@/components/alugueis/RentalCard";
import { RentalExpandedDetails } from "@/components/alugueis/RentalExpandedDetails";
import { CompetenceSwitcher } from "@/components/alugueis/CompetenceSwitcher";
import {
  effectiveCompetence,
  parseCompetenciaParam,
  readRememberedCompetence,
  rememberCompetence,
  rentalSearch,
} from "@/lib/rentals/competence-nav";
import {
  buildCompetenceBadges,
  countPending,
  eligibleForBadges,
  hasPending,
} from "@/lib/rentals/competence-status";
import { listRentalCompetenceStatus } from "@/lib/rentals/competence-status.functions";
import { RentalFormModal } from "@/components/alugueis/RentalFormModal";
import { RentalSkeleton } from "@/components/alugueis/RentalSkeleton";
import type { RentalContractFull, RentalFilter, RentalPeriodFilter } from "@/types/rental";
import { useSession } from "@/lib/auth-mock";
import { canSeeFinancialInsights } from "@/lib/access-control";
import { RentalMark } from "@/components/brand/RentalMark";
import { useRegisterPageSearch } from "@/lib/page-search";
import { useRentalFormRequest } from "@/lib/rentals/rental-form-ui";

export const Route = createFileRoute("/_app/alugueis")({
  head: () => ({
    meta: [
      { title: "Aluguéis e Emissões — Gestão Cordial/Morar" },
      {
        name: "description",
        content: "Contratos de aluguel, recibos e histórico de emissões do Gestão Cordial/Morar.",
      },
      { property: "og:title", content: "Aluguéis e Emissões — Gestão Cordial/Morar" },
      { property: "og:description", content: "Contratos, recibos e notas de cada aluguel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  validateSearch: (
    search: {
      id?: unknown;
      formulario?: unknown;
      etapa?: unknown;
      corretorId?: unknown;
      periodo?: unknown;
      imobiliaria?: unknown;
      status?: unknown;
      competencia?: unknown;
      pendencias?: unknown;
      busca?: unknown;
    } & SearchSchemaInput,
  ) => ({
    id: typeof search.id === "string" ? search.id : undefined,
    formulario: parseBrokerId(search.formulario),
    etapa: search.etapa === "vistorias" ? ("vistorias" as const) : undefined,
    corretorId: parseBrokerId(search.corretorId),
    periodo: parseOperationalPeriod(search.periodo),
    imobiliaria: parseAgency(search.imobiliaria),
    status: parseRentalStatus(search.status),
    competencia: parseCompetenciaParam(search.competencia),
    pendencias: search.pendencias === true || search.pendencias === "true" ? true : undefined,
    busca:
      typeof search.busca === "string" && search.busca.trim()
        ? search.busca.slice(0, 160)
        : undefined,
  }),
  component: GuardedPage,
});

function GuardedPage() {
  return (
    <RequireModuleAccess module="alugueis">
      <Page />
    </RequireModuleAccess>
  );
}

function Page() {
  const {
    id: highlightedId,
    formulario,
    etapa,
    corretorId,
    periodo,
    imobiliaria,
    status,
    competencia: competenciaParam,
    pendencias,
    busca,
  } = Route.useSearch();
  const competencia = effectiveCompetence(competenciaParam);
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const r = useRentals({
    initialFilter: status,
    corretorId,
    periodo,
    imobiliaria,
    search: busca ?? "",
  });
  const setSearch = useCallback(
    (value: string) => {
      void navigate({
        search: (prev) => rentalSearch(prev, { busca: value || undefined }),
        replace: true,
        resetScroll: false,
      });
    },
    [navigate],
  );
  useRegisterPageSearch({
    placeholder: "Buscar inquilino, proprietário, fiador ou imóvel…",
    value: r.search,
    onChange: setSearch,
  });
  const session = useSession();
  const canWrite = session?.permissions.includes("alugueis:write") === true;
  const canViewFinancialInsights = canSeeFinancialInsights(session);
  const [freshFormId, setFreshFormId] = useState<string>();
  const [editing, setEditing] = useState<{ contract: RentalContractFull; field?: string } | null>(
    null,
  );
  const loadDraft = useServerFn(getRentalWorkspaceDraft);
  const resumed = r.allContracts.find((contract) => contract.id === formulario);
  const draft = useQuery({
    queryKey: ["rentals", "workspace-draft", formulario, session?.id],
    queryFn: () => loadDraft({ data: { id: formulario! } }),
    enabled: !!formulario && !resumed,
  });
  const [selectedId, setSelectedId] = useState<string | null>(highlightedId ?? null);
  const selected = r.allContracts.find((contract) => contract.id === selectedId) ?? null;
  const newContractRequested = useRentalFormRequest((state) => state.requested);

  function openNew(id?: string) {
    const nextId = id ?? crypto.randomUUID();
    setFreshFormId(id ? undefined : nextId);
    setEditing(null);
    setSelectedId(null);
    void navigate({ search: (prev) => rentalSearch(prev, { formulario: nextId }) });
  }

  useEffect(() => {
    if (!newContractRequested) return;
    useRentalFormRequest.getState().consume();
    if (canWrite) openNew();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newContractRequested]);

  useEffect(() => {
    setSelectedId(highlightedId ?? null);
  }, [highlightedId]);

  function selectContract(id: string) {
    setSelectedId(id);
    void navigate({
      to: ".",
      search: (prev) => rentalSearch(prev, { id }),
    });
  }

  function clearSelection() {
    setSelectedId(null);
    void queryClient.invalidateQueries({ queryKey: ["rentals", "competence-status"] });
    if (highlightedId) {
      void navigate({
        to: ".",
        search: (prev) => rentalSearch(prev, {}),
        replace: true,
      });
    }
  }

  function changeCompetencia(next: string, replace = false) {
    rememberCompetence(next);
    void navigate({
      to: ".",
      search: (prev) =>
        rentalSearch(prev, {
          competencia: next,
          id: prev.id,
          formulario: prev.formulario,
          etapa: prev.etapa,
        }),
      replace,
      resetScroll: false,
    });
  }

  const viewedCompetence = useRef<string | null>(null);
  useEffect(() => {
    if (viewedCompetence.current === competencia) return;
    const firstVisit = viewedCompetence.current === null;
    viewedCompetence.current = competencia;
    if (firstVisit && !competenciaParam) {
      const saved = readRememberedCompetence();
      if (saved && saved !== competencia) {
        changeCompetencia(saved, true);
        return;
      }
    }
    rememberCompetence(competencia);
  }, [competencia, competenciaParam]);

  const statusContracts = r.contracts.filter((c) => eligibleForBadges(c.status));
  const statusIds = statusContracts.map((c) => c.id);
  const loadStatus = useServerFn(listRentalCompetenceStatus);
  const competenceStatus = useQuery({
    queryKey: [
      "rentals",
      "competence-status",
      session?.id,
      session?.perfil,
      r.agency,
      competencia,
      statusIds.join(","),
    ],
    queryFn: async () => {
      const result: ReturnType<typeof buildCompetenceBadges> = {};
      for (let start = 0; start < statusIds.length; start += 200) {
        const contracts = statusContracts.slice(start, start + 200);
        const batch = await loadStatus({
          data: { competencia, contractIds: contracts.map((c) => c.id) },
        });
        Object.assign(
          result,
          buildCompetenceBadges(
            contracts,
            batch.rows,
            batch.gates,
            batch.showNf && canViewFinancialInsights,
          ),
        );
      }
      return result;
    },
    enabled: statusIds.length > 0 && !!session,
    staleTime: 30_000,
  });
  const monthlyError = r.isError || competenceStatus.isError;
  const monthlyReady =
    !r.isLoading && !monthlyError && (!statusIds.length || competenceStatus.isSuccess);
  const badges = monthlyReady ? (competenceStatus.data ?? {}) : {};
  const pendingCount = monthlyReady ? countPending(badges) : null;
  const PendingIcon =
    pendingCount === null ? ListChecks : pendingCount > 0 ? ClipboardClock : ClipboardCheck;
  const onlyPending = !!pendencias;
  const visibleContracts = onlyPending
    ? r.contracts.filter((c) => hasPending(badges[c.id]))
    : r.contracts;
  const drafts = r.drafts.filter(
    (item) => r.agency === "todas" || item.brand === "ambas" || item.brand === r.agency,
  );
  const filtered =
    r.filter !== "todos" || !!busca || onlyPending || !!corretorId || !!periodo || !!imobiliaria;
  const clearFilters = () =>
    void navigate({
      search: (prev) =>
        rentalSearch(prev, {
          status: undefined,
          pendencias: undefined,
          busca: undefined,
          corretorId: undefined,
          periodo: undefined,
          imobiliaria: undefined,
        }),
      resetScroll: false,
    });

  return (
    <>
      <header className="mb-3 rounded-2xl border border-border bg-card px-3 py-2.5 shadow-sm sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
              <RentalMark className="size-6" aria-hidden />
            </span>
            <h1 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">
              Aluguéis
            </h1>
          </div>
          {canWrite && (
            <Button className="min-h-11" onClick={() => openNew()}>
              <Plus aria-hidden className="size-4" />
              Novo aluguel
            </Button>
          )}
        </div>
      </header>
      <section
        aria-label="Operação mensal"
        data-rental-brand={r.agency}
        className="rental-month-workspace"
      >
        <CompetenceSwitcher value={competencia} onChange={changeCompetencia} brand={r.agency} />
        <button
          type="button"
          className="rental-pending"
          aria-pressed={onlyPending}
          data-pending={pendingCount === null ? "loading" : pendingCount > 0 ? "yes" : "clear"}
          onClick={() =>
            void navigate({
              search: (prev) => rentalSearch(prev, { pendencias: onlyPending ? undefined : true }),
              resetScroll: false,
            })
          }
        >
          <span className="rental-pending-icon">
            <PendingIcon size={19} aria-hidden />
          </span>
          <span>Pendentes nesta competência</span>
          <strong aria-live="polite">{pendingCount ?? "—"}</strong>
        </button>
        {monthlyError ? (
          <p role="alert" className="w-full text-xs text-destructive">
            Situação do mês indisponível.{" "}
            <Button
              variant="link"
              size="sm"
              onClick={() =>
                r.isError ? void r.refreshContracts() : void competenceStatus.refetch()
              }
            >
              Tentar novamente
            </Button>
          </p>
        ) : (
          !monthlyReady && (
            <p role="status" className="text-xs text-muted-foreground">
              Consultando a competência…
            </p>
          )
        )}
      </section>
      <section className="mb-4">
        <RentalKpiCards
          kpis={r.kpisError ? undefined : r.kpis}
          canViewFinancialInsights={canViewFinancialInsights}
        />
        {r.kpisError && (
          <p role="alert" className="text-xs text-destructive">
            Indicadores indisponíveis.{" "}
            <Button variant="link" onClick={() => void r.retryKpis()}>
              Tentar novamente
            </Button>
          </p>
        )}
      </section>
      {canWrite && drafts.length > 0 && (
        <details className="mb-4 rounded-xl border border-dashed border-border bg-muted/25 px-3">
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
            <FolderPen aria-hidden className="mr-1 inline size-4 text-primary" /> Rascunhos (
            {drafts.length})
          </summary>
          <ul className="mb-3 flex flex-wrap gap-2">
            {drafts.map((item) => (
              <li key={item.id}>
                <Button variant="outline" className="min-h-11" onClick={() => openNew(item.id)}>
                  Retomar{" "}
                  {item.name || (item.brand === "morar" ? "aluguel Morar" : "aluguel Cordial")}
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {r.isDraftsError && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          Não foi possível carregar os rascunhos.
        </p>
      )}
      <section className="mb-4">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-1">
          <h2 className="font-display text-lg font-semibold">Contratos de aluguel</h2>
          {filtered && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <RotateCcw aria-hidden className="size-3.5" />
              Limpar filtros
            </Button>
          )}
        </div>
        {(corretorId || periodo || imobiliaria) && (
          <p className="mb-2 text-xs text-muted-foreground">
            {[
              corretorId && "Corretor selecionado",
              periodo &&
                {
                  todos: "Todo o período",
                  mes: "Este mês",
                  ultimos_30: "Últimos 30 dias",
                  trimestre: "Trimestre",
                  ano: "Ano",
                }[periodo],
              imobiliaria && "Imobiliária: " + imobiliaria,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        <RentalFilters
          filter={r.filter}
          onFilterChange={(next) =>
            void navigate({
              search: (prev) => rentalSearch(prev, { status: next === "todos" ? undefined : next }),
              resetScroll: false,
            })
          }
          search={r.search}
          onSearchChange={setSearch}
        />
      </section>

      <section>
        {r.isLoading ? (
          <RentalSkeleton />
        ) : r.isError ? (
          <div className="glass-panel rounded-3xl p-6 text-center text-xs text-rose-700">
            Não foi possível carregar os aluguéis.{" "}
            <Button variant="link" onClick={() => void r.refreshContracts()}>
              Tentar novamente
            </Button>
          </div>
        ) : r.allContracts.length === 0 ? (
          <p className="rounded-xl border bg-card p-5 text-sm">
            Nenhum aluguel cadastrado neste escopo.
          </p>
        ) : onlyPending && !monthlyReady ? (
          <p role="status" className="rounded-xl border bg-card p-5 text-sm">
            {monthlyError
              ? "A lista de pendências depende da consulta do mês."
              : "Consultando os contratos pendentes…"}
          </p>
        ) : visibleContracts.length === 0 ? (
          <div className="glass-panel rounded-3xl p-6 text-center text-xs text-foreground/60">
            {onlyPending
              ? "Nenhuma pendência nesta competência para os contratos filtrados."
              : "Nenhum contrato encontrado para este filtro."}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visibleContracts.map((c) => (
              <RentalCard
                key={c.id}
                contract={c}
                badges={badges[c.id]}
                badgesLoading={!monthlyReady && eligibleForBadges(c.status)}
                badgesError={monthlyError && eligibleForBadges(c.status)}
                showCommission={canViewFinancialInsights}
                onClick={() => selectContract(c.id)}
              />
            ))}
          </div>
        )}
      </section>

      {formulario && draft.isError && !resumed && (
        <p className="my-3 text-sm text-destructive" role="alert">
          Não foi possível retomar o rascunho.{" "}
          <Button variant="link" onClick={() => draft.refetch()}>
            Tentar novamente
          </Button>
        </p>
      )}
      {formulario &&
        formulario !== freshFormId &&
        !r.isLoading &&
        draft.isSuccess &&
        !resumed &&
        !draft.data && (
          <p role="alert" className="my-3 text-sm text-destructive">
            Aluguel não encontrado ou fora do seu escopo.
          </p>
        )}
      {(editing || (formulario && (resumed || draft.data || formulario === freshFormId))) && (
        <RentalFormModal
          key={editing?.contract.id ?? formulario}
          open
          onOpenChange={(open) => {
            if (open) return;
            if (editing) {
              const id = editing.contract.id;
              setEditing(null);
              if (editing.field)
                void navigate({
                  search: (prev) => rentalSearch(prev, { id, etapa: "vistorias" }),
                });
            }
            if (formulario) {
              setFreshFormId(undefined);
              void navigate({
                search: (prev) => rentalSearch(prev, {}),
                replace: true,
              });
            }
          }}
          workspaceId={editing?.contract.id ?? formulario!}
          resumeForm={!editing}
          focusField={editing?.field}
          returnToInspections={etapa === "vistorias"}
          properties={r.properties}
          tenants={r.tenants}
          onSubmit={r.saveRental}
          onSaveDraft={r.saveDraft}
          onConfirmed={async () => {
            await r.refreshContracts();
            if (formulario) await draft.refetch();
          }}
          isSaving={r.isSaving}
          initial={editing?.contract ?? resumed ?? null}
          draft={draft.data}
        />
      )}

      <RentalExpandedDetails
        contract={selected}
        competencia={competencia}
        onCompetenciaChange={changeCompetencia}
        open={!editing && selectedId !== null && selected !== null}
        returnToInspections={etapa === "vistorias"}
        onContractConfirmed={async () => {
          await r.refreshContracts();
        }}
        onOpenChange={(o) => !o && clearSelection()}
        onEdit={(contract, field) => {
          if (!field) clearSelection();
          setEditing({ contract, field });
        }}
        onClose={async (id) => {
          await r.closeRental(id);
          clearSelection();
        }}
        onRenew={async (id) => {
          if (!selected) return;
          const d = new Date(selected.dataFim);
          d.setFullYear(d.getFullYear() + 1);
          await r.renewRental(id, d.toISOString().slice(0, 10));
          clearSelection();
        }}
        onMarkPaid={async (id) => {
          await r.markPaid(id);
        }}
        onDelete={async (id, options) => {
          await r.deleteRental(id, options);
          clearSelection();
        }}
      />
    </>
  );
}

const BROKER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const rentalPeriods = new Set<RentalPeriodFilter>(["mes", "ultimos_30", "trimestre", "ano"]);

function parseBrokerId(value: unknown) {
  return typeof value === "string" && BROKER_ID_PATTERN.test(value) ? value : undefined;
}

function parseOperationalPeriod(value: unknown): RentalPeriodFilter | undefined {
  return typeof value === "string" && rentalPeriods.has(value as RentalPeriodFilter)
    ? (value as RentalPeriodFilter)
    : undefined;
}

function parseAgency(value: unknown): "todas" | "cordial" | "morar" | undefined {
  return value === "todas" || value === "cordial" || value === "morar" ? value : undefined;
}

function parseRentalStatus(value: unknown): RentalFilter | undefined {
  if (value === "ativo" || value === "ativos") return "ativos";
  if (value === "pendente_assinatura" || value === "pendentes") return "pendentes";
  if (value === "vencido" || value === "vencidos") return "vencidos";
  if (value === "encerrado" || value === "cancelado" || value === "encerrados") return "encerrados";
  if (value === "atrasado" || value === "atrasados") return "atrasados";
  return undefined;
}
