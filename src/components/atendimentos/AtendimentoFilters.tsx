import { useState, type ReactNode } from "react";
import { ChevronDown, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import {
  atendimentoFinalidadeLabel,
  atendimentoFinalidadeOptions,
  atendimentoFonteProspeccaoLabel,
  atendimentoFonteProspeccaoOptions,
  atendimentoOrigemLabel,
  atendimentoOrigemOptions,
  atendimentoPrioridadeLabel,
  atendimentoPrioridadeOptions,
  atendimentoStatusLabel,
  atendimentoStatusOptions,
  atendimentoTipoImovelLabel,
  atendimentoTipoImovelOptions,
} from "@/types/atendimento";
import {
  defaultAtendimentoFilters,
  type AtendimentoFilters as AtendimentoFiltersState,
} from "@/hooks/useAttendances";
import { cn } from "@/lib/utils";

const periodOptions = [
  { value: "todos", label: "Todo período" },
  { value: "hoje", label: "Hoje" },
  { value: "sete_dias", label: "Últimos 7 dias" },
  { value: "mes", label: "Este mês" },
] as const;

export function countActiveAtendimentoFilters(filters: AtendimentoFiltersState) {
  return [
    filters.status,
    filters.finalidade,
    filters.tipoImovel,
    filters.origem,
    filters.fonteProspeccao,
    filters.corretor,
    filters.prioridade,
    filters.periodo,
  ].filter((value) => value !== "todos").length;
}

export type ActiveFilterChip = {
  key: keyof AtendimentoFiltersState;
  label: string;
};

export function getActiveAtendimentoFilterChips(
  filters: AtendimentoFiltersState,
  brokerOptions: Array<{ id: string; nome: string }> = [],
): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];
  if (filters.status !== "todos") {
    chips.push({ key: "status", label: `Status: ${atendimentoStatusLabel(filters.status)}` });
  }
  if (filters.finalidade !== "todos") {
    chips.push({
      key: "finalidade",
      label: `Finalidade: ${atendimentoFinalidadeLabel(filters.finalidade)}`,
    });
  }
  if (filters.tipoImovel !== "todos") {
    chips.push({
      key: "tipoImovel",
      label: `Imóvel: ${atendimentoTipoImovelLabel(filters.tipoImovel)}`,
    });
  }
  if (filters.origem !== "todos") {
    chips.push({ key: "origem", label: `Origem: ${atendimentoOrigemLabel(filters.origem)}` });
  }
  if (filters.fonteProspeccao !== "todos") {
    const label =
      filters.fonteProspeccao === "nao_informado"
        ? "Não informado"
        : atendimentoFonteProspeccaoLabel(filters.fonteProspeccao);
    chips.push({ key: "fonteProspeccao", label: `Prospecção: ${label}` });
  }
  if (filters.corretor !== "todos") {
    const brokerName =
      brokerOptions.find((b) => b.id === filters.corretor)?.nome ?? "Corretor selecionado";
    chips.push({ key: "corretor", label: `Corretor: ${brokerName}` });
  }
  if (filters.prioridade !== "todos") {
    chips.push({
      key: "prioridade",
      label: `Prioridade: ${atendimentoPrioridadeLabel(filters.prioridade)}`,
    });
  }
  if (filters.periodo !== "todos") {
    const periodLabel =
      periodOptions.find((p) => p.value === filters.periodo)?.label ?? filters.periodo;
    chips.push({ key: "periodo", label: `Período: ${periodLabel}` });
  }
  return chips;
}

export function AtendimentoFilters({
  query,
  onQueryChange,
  filters,
  onFiltersChange,
  brokerOptions = [],
  toolbar = true,
  open,
}: {
  query?: string;
  onQueryChange?: (value: string) => void;
  /** When false the search/toggle row is hidden and `open` controls the panel. */
  toolbar?: boolean;
  open?: boolean;
  filters: AtendimentoFiltersState;
  onFiltersChange: (filters: AtendimentoFiltersState) => void;
  brokerOptions?: Array<{ id: string; nome: string }>;
}) {
  const [localShow, setShowFilters] = useState(false);
  const showFilters = toolbar ? localShow : Boolean(open);
  const sortedBrokerOptions = [...brokerOptions]
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .map((c) => ({ id: c.id, label: c.nome }));
  const activeCount = countActiveAtendimentoFilters(filters);
  const isDefault = activeCount === 0;

  return (
    <section
      aria-label="Filtros de atendimentos"
      className={cn(toolbar ? "space-y-2.5" : !showFilters && "hidden")}
    >
      {toolbar && query !== undefined && onQueryChange && (
        <div className="flex gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--att-primary)]">
            <Search className="size-4 shrink-0 text-[var(--att-primary)]" />
            <input
              aria-label="Buscar em todos os atendimentos"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Buscar nome, telefone, bairro, origem, corretor..."
              className="min-w-0 flex-1 bg-transparent text-sm text-[var(--att-ink)] outline-none placeholder:text-[var(--att-ink-secondary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => onQueryChange("")}
                aria-label="Limpar busca"
                className="rounded-md p-1 text-[var(--att-ink-secondary)] hover:text-[var(--att-ink)]"
              >
                <X className="size-4" />
              </button>
            )}
          </label>
          <button
            type="button"
            onClick={() => setShowFilters((current) => !current)}
            className={cn(
              "relative flex min-h-10 shrink-0 items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition duration-150",
              showFilters || activeCount > 0
                ? "border-[var(--att-primary)] bg-[var(--att-primary-soft)] text-[var(--att-primary)]"
                : "border-[var(--att-border)] bg-[var(--att-surface-elevated)] text-[var(--att-ink)] hover:border-[var(--att-border-strong)]",
            )}
            aria-expanded={showFilters}
          >
            <SlidersHorizontal className="size-4" />
            Filtros
            {activeCount > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-[var(--att-primary)] text-[11px] font-bold tabular-nums text-white">
                {activeCount}
              </span>
            )}
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform duration-150",
                showFilters && "rotate-180",
              )}
            />
          </button>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={() => onFiltersChange(defaultAtendimentoFilters)}
              className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] px-3 text-xs font-semibold text-[var(--att-ink-secondary)] hover:text-[var(--att-ink)]"
              aria-label="Limpar filtros"
            >
              <RotateCcw className="size-3.5" />
            </button>
          )}
        </div>
      )}

      {showFilters && (
        <div className="rounded-2xl border border-[var(--att-border)] bg-[var(--att-surface-elevated)] p-3 shadow-xs transition-opacity duration-150">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-4 xl:flex xl:flex-wrap xl:items-center">
            <FilterShell label="Status">
              <Select
                ariaLabel="Filtrar por status"
                value={filters.status}
                onChange={(value) => onFiltersChange({ ...filters, status: value as never })}
              >
                <option value="todos">Todos os status</option>
                {atendimentoStatusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FilterShell>
            <FilterShell label="Finalidade">
              <Select
                ariaLabel="Filtrar por finalidade"
                value={filters.finalidade}
                onChange={(value) => onFiltersChange({ ...filters, finalidade: value as never })}
              >
                <option value="todos">Todas as finalidades</option>
                {atendimentoFinalidadeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FilterShell>
            <FilterShell label="Tipo de imóvel">
              <Select
                ariaLabel="Filtrar por tipo de imóvel"
                value={filters.tipoImovel}
                onChange={(value) => onFiltersChange({ ...filters, tipoImovel: value as never })}
              >
                <option value="todos">Todos os tipos</option>
                {atendimentoTipoImovelOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FilterShell>
            <FilterShell label="Origem">
              <Select
                ariaLabel="Filtrar por origem"
                value={filters.origem}
                onChange={(value) => onFiltersChange({ ...filters, origem: value as never })}
              >
                <option value="todos">Todas as origens</option>
                {atendimentoOrigemOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FilterShell>
            <FilterShell label="Fonte de prospecção">
              <Select
                ariaLabel="Filtrar por fonte de prospecção"
                value={filters.fonteProspeccao}
                onChange={(value) =>
                  onFiltersChange({ ...filters, fonteProspeccao: value as never })
                }
              >
                <option value="todos">Todas as fontes</option>
                {atendimentoFonteProspeccaoOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
                <option value="nao_informado">Não informado</option>
              </Select>
            </FilterShell>
            <FilterShell label="Corretor">
              <Select
                ariaLabel="Filtrar por corretor"
                value={filters.corretor}
                onChange={(value) => onFiltersChange({ ...filters, corretor: value })}
              >
                <option value="todos">Todos os corretores</option>
                {sortedBrokerOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FilterShell>
            <FilterShell label="Prioridade">
              <Select
                ariaLabel="Filtrar por prioridade"
                value={filters.prioridade}
                onChange={(value) => onFiltersChange({ ...filters, prioridade: value as never })}
              >
                <option value="todos">Todas as prioridades</option>
                {atendimentoPrioridadeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FilterShell>
            <FilterShell label="Período">
              <Select
                ariaLabel="Filtrar por período"
                value={filters.periodo}
                onChange={(value) => onFiltersChange({ ...filters, periodo: value as never })}
              >
                {periodOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FilterShell>
            <button
              type="button"
              onClick={() => onFiltersChange(defaultAtendimentoFilters)}
              disabled={isDefault}
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface-subtle)] px-3 text-xs font-semibold text-[var(--att-ink)] transition duration-150 hover:border-[var(--att-border-strong)] disabled:opacity-40 sm:col-span-2 md:col-span-4 xl:ml-auto xl:col-span-1"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Limpar filtros
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function FilterShell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-h-10 min-w-0 items-center gap-1.5 rounded-xl border border-[var(--att-border)] bg-[var(--att-surface)] px-2.5 text-xs focus-within:border-[var(--att-primary)] focus-within:ring-2 focus-within:ring-[var(--att-primary)]/20">
      <span className="sr-only">{label}</span>
      {children}
    </label>
  );
}

function Select({
  ariaLabel,
  value,
  onChange,
  children,
}: {
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="min-w-0 max-w-full flex-1 bg-transparent py-1.5 text-xs font-semibold text-[var(--att-ink)] outline-none xl:max-w-[11.5rem]"
    >
      {children}
    </select>
  );
}
