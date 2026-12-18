import { recommendationFilters } from "@/lib/cordial-site/recommendation-filters";
import { measureAudienceAction } from "@/lib/site-audience/client";
import { siteOrderLabels } from "@/lib/cordial-site/search-settings";
import { useEffect, useRef, useState } from "react";
import { useHydrated, useNavigate, useRouterState } from "@tanstack/react-router";
import * as Dialog from "@radix-ui/react-dialog";
import {
  LayoutGrid,
  List,
  SlidersHorizontal,
  X,
  ArrowLeft,
  ArrowRight,
  SearchX,
} from "lucide-react";
import {
  defaultSearch,
  searchSchema,
  searchParams,
  type SiteSearch,
  type SiteCatalog,
} from "@/lib/cordial-site/contract";
import { sitePath } from "@/lib/cordial-site/presentation";
import { PropertyCard } from "./PropertyCard";
import { resetSpeculativeScope } from "@/lib/cordial-site/card-photo-preload";

/** New filters, page or layout: fresh preparation budget, queued speculative work dropped. */
function SpeculativeScope({ scope }: { scope: string }) {
  useEffect(() => resetSpeculativeScope(scope), [scope]);
  return null;
}
import { SearchForm } from "./SearchForm";
import { searchLabels } from "@/lib/cordial-site/search-labels";
import { getSiteBrand } from "@/lib/cordial-site/brand";
import { useSiteBrand, useSite } from "@/lib/cordial-site/context";
import { SiteLink } from "./SiteShell";
import {
  readSearchCardOrigin,
  readSearchCardScroll,
  trackSiteEvent,
} from "@/lib/cordial-site/experience";
export function ResultsPage({
  result,
  search,
  failed = false,
  hasPrevious = false,
  onRetry,
}: {
  result: SiteCatalog;
  search: SiteSearch;
  failed?: boolean;
  hasPrevious?: boolean;
  onRetry?: () => void;
}) {
  const { settings, facets } = useSite();
  const brand = useSiteBrand();
  const config = getSiteBrand(brand);
  const compactWidth = brand === "cordial" ? 36 : 40;
  const photoSizes =
    search.visualizacao === "lista"
      ? `(max-width: 640px) calc(100vw - ${compactWidth}px), (max-width: 900px) 280px, 330px`
      : [
          `(max-width: 640px) calc(100vw - ${compactWidth}px)`,
          brand === "cordial" && "(max-width: 768px) calc((100vw - 56px) / 2)",
          "(max-width: 900px) calc((100vw - 84px) / 2)",
          "(max-width: 1120px) calc((100vw - 104px) / 3)",
          "min(410px, calc((100vw - 146px) / 3))",
        ]
          .filter(Boolean)
          .join(", ");
  const hydrated = useHydrated();
  const [filters, setFilters] = useState(false);
  const [referenceOpen, setReferenceOpen] = useState(!!search.referencia);
  const loading = useRouterState({
    select: (state) => state.isLoading && state.location.pathname.endsWith("/buscar"),
  });
  const refreshing = hydrated && loading;
  // A slow loader keeps the last confirmed cards on screen. Reopening the drawer
  // during that request must start from the latest applied URL, not the old list.
  const pending = useRouterState({
    select: (state) =>
      state.isLoading && state.location.pathname.endsWith("/buscar") ? state.location.search : null,
  });
  const next = pending && searchSchema.safeParse(pending);
  const applied = next?.success ? next.data : search;
  const restoredCard = useRef<string | null>(null);
  useEffect(() => {
    if (refreshing) return;
    const propertyId = readSearchCardOrigin(brand);
    const originScroll = readSearchCardScroll(brand);
    if (!propertyId) {
      restoredCard.current = null;
      return;
    }
    const restoration = `${location.pathname}${location.search}:${propertyId}`;
    if (restoredCard.current === restoration) return;
    const frame = requestAnimationFrame(() => {
      // A user who already chose a field/modal must not be refocused by a later refresh.
      restoredCard.current = restoration;
      if (
        (document.activeElement && document.activeElement !== document.body) ||
        document.querySelector(
          '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [aria-modal="true"]',
        )
      )
        return;
      const origin = document.querySelector<HTMLAnchorElement>(
        `a[data-public-property="${propertyId}"]`,
      );
      if (originScroll !== null) window.scrollTo({ top: originScroll, behavior: "instant" });
      (origin ?? document.querySelector<HTMLElement>("[data-recommendations-trigger]"))?.focus({
        preventScroll: true,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [brand, result.items, refreshing]);
  const navigate = useNavigate();
  const change = (patch: Partial<SiteSearch>) => {
    if (!("ordem" in patch)) measureAudienceAction(brand, { kind: "search" });
    if (brand === "cordial")
      trackSiteEvent("filter_changed", { source: `results:${Object.keys(patch).join(",")}` });
    void navigate({
      to: `${config.basePath}/buscar`,
      search: { ...applied, ...patch, pagina: 1 },
      resetScroll: false,
    });
  };
  const chips = Object.entries(search).filter(
    ([k, v]) => k in searchLabels && v != null && v !== defaultSearch[k as keyof SiteSearch],
  );
  const pageCount = failed ? 0 : Math.ceil(result.total / result.pageSize);
  const title =
    search.finalidade === "venda"
      ? "Imóveis à venda"
      : search.finalidade === "aluguel"
        ? "Imóveis para alugar"
        : "Comprar ou alugar";
  return (
    <div
      className="cs-container cs-results-page"
      data-recommendation-filters={JSON.stringify(
        failed || refreshing ? null : recommendationFilters(search, facets),
      )}
    >
      <div className="cs-results-heading">
        <h1>{title}</h1>
      </div>
      <div className="cs-quick-filters">
        {!search.referencia && (
          <button
            className="cs-button cs-button-light cs-reference-toggle"
            aria-expanded={referenceOpen}
            onClick={() => setReferenceOpen((value) => !value)}
          >
            Buscar por código
          </button>
        )}
        {(referenceOpen || search.referencia) && (
          <form
            className="cs-reference-search"
            onSubmit={(event) => {
              event.preventDefault();
              const code = new FormData(event.currentTarget).get("referencia");
              change({
                referencia: typeof code === "string" ? code.trim() || undefined : undefined,
                exata: "sim",
              });
            }}
          >
            <label>
              <span>Referência {config.shortName}</span>
              <input
                name="referencia"
                autoFocus={referenceOpen && !search.referencia}
                key={search.referencia ?? ""}
                defaultValue={search.referencia ?? ""}
                placeholder="Buscar por código"
                maxLength={80}
              />
            </label>
            <button className="cs-button" type="submit">
              Buscar
            </button>
            {chips.some(([key]) => !["referencia", "exata"].includes(key)) && (
              <small>Os demais filtros também se aplicam.</small>
            )}
            {search.referencia && chips.some(([key]) => !["referencia", "exata"].includes(key)) && (
              <button
                type="button"
                className="cs-text-link"
                onClick={() =>
                  void navigate({
                    to: `${config.basePath}/buscar`,
                    search: {
                      ...defaultSearch,
                      referencia: search.referencia,
                      exata: search.exata,
                      visualizacao: search.visualizacao,
                    },
                  })
                }
              >
                Pesquisar somente esta referência
              </button>
            )}
          </form>
        )}
        <div className="cs-result-purpose" role="group" aria-label="Finalidade">
          {[
            ["", "Todos"],
            ["venda", "Comprar"],
            ["aluguel", "Alugar"],
          ].map(([v, l]) => (
            <button
              key={v}
              aria-pressed={(search.finalidade ?? "") === v}
              className={(search.finalidade ?? "") === v ? "is-active" : ""}
              onClick={() => {
                if ((search.finalidade ?? "") !== v)
                  change({
                    finalidade: v ? (v as "venda" | "aluguel") : undefined,
                    precoMin: undefined,
                    precoMax: undefined,
                  });
              }}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="cs-results-toolbar">
        <p role="status" aria-live="polite" aria-busy={refreshing}>
          {failed ? (
            hasPrevious ? (
              "Resultados da última busca confirmada"
            ) : (
              "Quantidade não confirmada"
            )
          ) : (
            <>
              <strong>{result.total}</strong>{" "}
              {result.total === 1 ? "imóvel encontrado" : "imóveis encontrados"}
            </>
          )}
          {refreshing && <span className="cs-results-updating"> · Atualizando resultados…</span>}
        </p>
        <div>
          <Dialog.Root open={filters} onOpenChange={setFilters}>
            <Dialog.Trigger
              disabled={!hydrated}
              aria-busy={!hydrated}
              className="cs-button cs-button-light cs-filter-trigger"
            >
              <SlidersHorizontal size={18} />
              Filtros ({chips.length})
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className={`${config.themeClass} cs-dialog-overlay`} />
              <Dialog.Content className={`${config.themeClass} cs-drawer cs-filter-drawer`}>
                <Dialog.Title>Encontre seu imóvel</Dialog.Title>
                <Dialog.Description>
                  Combine filtros e aplique uma vez. Fechar sem aplicar descarta as alterações.
                </Dialog.Description>
                <Dialog.Close
                  className="cs-icon-button cs-dialog-close"
                  aria-label="Fechar filtros"
                >
                  <X />
                </Dialog.Close>
                <SearchForm initial={applied} onApplied={() => setFilters(false)} />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <label className="cs-sort">
            <span className="cs-sr-only">Ordenar imóveis</span>
            <select
              value={search.ordem}
              onChange={(e) => change({ ordem: e.target.value as SiteSearch["ordem"] })}
            >
              {Object.entries(siteOrderLabels).map(([order, label]) => (
                <option value={order} key={order}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div className="cs-view-toggle" aria-label="Visualização">
            {[
              ["grade", LayoutGrid],
              ["lista", List],
            ].map(([v, Icon]) => {
              const I = Icon as typeof List;
              return (
                <button
                  key={String(v)}
                  className="cs-icon-button"
                  aria-label={v === "grade" ? "Exibir grade" : "Exibir lista"}
                  aria-pressed={search.visualizacao === v}
                  onClick={() =>
                    void navigate({
                      to: `${config.basePath}/buscar`,
                      search: { ...search, visualizacao: v as SiteSearch["visualizacao"] },
                      resetScroll: false,
                    })
                  }
                >
                  <I size={19} />
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {chips.length > 0 && (
        <div key={searchParams(search)} className="cs-filter-chips" aria-label="Filtros aplicados">
          {chips.map(([k, v]) => (
            <button
              key={k}
              onClick={() =>
                change({ [k]: undefined, ...(k === "cidade" ? { bairro: undefined } : {}) })
              }
              aria-label={`Remover ${searchLabels[k]}: ${v}`}
            >
              {searchLabels[k]}: {criterionLabel(k, v)}
              <X size={14} />
            </button>
          ))}
          <SiteLink to={sitePath("/buscar")}>Limpar tudo</SiteLink>
        </div>
      )}
      {failed && (
        <div className="cs-inline-state cs-results-error" role="alert">
          <p>
            Não foi possível atualizar esta busca. Seus filtros foram preservados.
            {hasPrevious
              ? " Os imóveis abaixo pertencem à última busca confirmada."
              : " Tente novamente para consultar os imóveis."}
          </p>
          <button className="cs-button cs-button-light" type="button" onClick={onRetry}>
            Tentar novamente
          </button>
        </div>
      )}
      <SpeculativeScope
        scope={`${brand}:${JSON.stringify(search)}|${result.items.map((p) => p.id).join(",")}`}
      />
      {result.items.length ? (
        <div
          className={`cs-property-grid ${search.visualizacao === "lista" ? "cs-property-list" : ""}`}
        >
          {result.items.map((p, i) => (
            <PropertyCard
              property={p}
              key={p.id}
              priority={i === 0}
              sizes={photoSizes}
              showReference={settings.visibility?.results.reference}
              showCharacteristics={settings.visibility?.results.characteristics}
            />
          ))}
        </div>
      ) : !failed ? (
        <div className="cs-state">
          <SearchX size={38} />
          <h2>
            {result.total > 0
              ? "Esta página não tem imóveis."
              : "Ainda não encontramos essa combinação."}
          </h2>
          <p>
            {result.total > 0
              ? "O catálogo mudou. Volte à primeira página para ver os imóveis disponíveis."
              : "Experimente ampliar a faixa de valor, escolher outro bairro ou falar com a equipe."}
          </p>
          <SiteLink
            className="cs-button"
            to={sitePath(
              result.total > 0 ? `/buscar?${searchParams({ ...search, pagina: 1 })}` : "/buscar",
              brand,
            )}
          >
            {result.total > 0 ? "Voltar à primeira página" : "Ver todos os imóveis"}{" "}
            <ArrowRight size={18} />
          </SiteLink>
          <SiteLink className="cs-text-link" to={sitePath("/contato", brand)}>
            Pedir ajuda à equipe {config.shortName}
          </SiteLink>
        </div>
      ) : null}
      {pageCount > 1 && (
        <nav className="cs-pagination" aria-label="Paginação dos imóveis">
          {search.pagina > 1 ? (
            <SiteLink
              to={sitePath(`/buscar?${searchParams({ ...search, pagina: search.pagina - 1 })}`)}
              aria-label="Página anterior"
            >
              <ArrowLeft size={18} />
            </SiteLink>
          ) : (
            <span aria-disabled="true">
              <ArrowLeft size={18} />
            </span>
          )}
          {Array.from(
            new Set([
              1,
              ...Array.from({ length: 5 }, (_, i) => search.pagina - 2 + i).filter(
                (p) => p > 1 && p < pageCount,
              ),
              pageCount,
            ]),
          ).map((p) => (
            <SiteLink
              key={p}
              to={sitePath(`/buscar?${searchParams({ ...search, pagina: p })}`)}
              aria-current={p === search.pagina ? "page" : undefined}
            >
              {p}
            </SiteLink>
          ))}
          {search.pagina < pageCount ? (
            <SiteLink
              to={sitePath(`/buscar?${searchParams({ ...search, pagina: search.pagina + 1 })}`)}
              aria-label="Próxima página"
            >
              <ArrowRight size={18} />
            </SiteLink>
          ) : (
            <span aria-disabled="true">
              <ArrowRight size={18} />
            </span>
          )}
        </nav>
      )}
    </div>
  );
}

function criterionLabel(key: string, value: string | number) {
  if (key === "precoMin" || key === "precoMax")
    return Number(value).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
      maximumFractionDigits: 0,
    });
  if (key === "contagem") return "Exata";
  if (key === "exata") return "Parcial";
  return (
    (
      { sim: "Sim", nao: "Não", consulte: "Sob consulta", fixo: "Preço informado" } as Record<
        string,
        string
      >
    )[value] ?? value
  );
}
