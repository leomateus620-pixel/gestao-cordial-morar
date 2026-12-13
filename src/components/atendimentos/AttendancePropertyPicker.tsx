import { useEffect, useId, useRef, useState } from "react";
import { useInfiniteQuery, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { useSession } from "@/lib/auth-mock";
import {
  getSimilarAttendanceProperties,
  searchAttendanceProperties,
  type AttendanceProperty,
  type AttendancePropertyLink,
} from "@/lib/attendances/property-options.functions";
import {
  ATTENDANCE_PROPERTY_LIMIT,
  ATTENDANCE_PROPERTY_PAGE_SIZE,
  selectedPropertyKey,
  type PropertySelection,
} from "@/lib/attendances/linked-property-selection";
import type { AtendimentoFinalidade, ImobiliariaAtendimento } from "@/types/atendimento";
import {
  alternateCodeLabel,
  PropertyCard,
  PropertyReadError,
  propertyCodeLabel,
} from "./AttendancePropertyCards";

type Props = {
  agency: ImobiliariaAtendimento;
  purpose: AtendimentoFinalidade;
  editing: boolean;
  contact?: boolean;
  secondaryOnly?: boolean;
  onPromote?: (key: string) => void;
  checking: boolean;
  saved: UseQueryResult<AttendancePropertyLink[], Error>;
  selected: PropertySelection[];
  onSelect: (items: PropertySelection[]) => void;
};

const actionClass =
  "min-h-10 rounded-lg px-1.5 text-xs font-semibold text-primary hover:underline disabled:opacity-50";

export default function AttendancePropertyPicker({
  agency,
  purpose,
  editing,
  checking,
  saved,
  selected,
  onSelect,
  contact = false,
  secondaryOnly = false,
  onPromote,
}: Props) {
  const user = useSession();
  const [term, setTerm] = useState("");
  const [search, setSearch] = useState("");
  const [browsing, setBrowsing] = useState(false);
  const [similarOpen, setSimilarOpen] = useState(true);
  const [referenceId, setReferenceId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const searchPanel = useId();
  const similarPanel = useId();
  useEffect(() => {
    const timer = setTimeout(() => setSearch(term.trim()), 220);
    return () => clearTimeout(timer);
  }, [term]);
  useEffect(() => {
    if (browsing) searchInput.current?.focus({ preventScroll: true });
  }, [browsing]);

  const limit = selected.length >= ATTENDANCE_PROPERTY_LIMIT;
  const unresolved = editing && !saved.data;
  const unavailable = checking || unresolved;
  const selectedIds = selected.flatMap(({ property }) => (property ? [property.id] : [])).sort();
  const selectedSet = new Set(selectedIds);
  const reference =
    selected.find(({ property }) => property?.id === referenceId)?.property ??
    selected[0]?.property;
  const key = [user?.id, user?.perfil, agency, purpose];
  const list = useInfiniteQuery({
    queryKey: ["attendance-property-search", ...key, search],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      searchAttendanceProperties({ data: { agency, purpose, term: search, offset: pageParam } }),
    getNextPageParam: (page, _pages, offset) =>
      page.hasMore ? offset + ATTENDANCE_PROPERTY_PAGE_SIZE : undefined,
    enabled: !!user && browsing && !unresolved,
    gcTime: 0,
    retry: false,
  });
  const similar = useQuery({
    queryKey: ["attendance-property-similar", ...key, reference?.id, selectedIds],
    queryFn: () =>
      getSimilarAttendanceProperties({
        data: { agency, purpose, id: reference!.id, exclude: selectedIds },
      }),
    enabled: !!user && !!reference && similarOpen,
    gcTime: 0,
    retry: false,
  });

  function add(property: AttendanceProperty) {
    if (limit || unavailable || selectedSet.has(property.id)) return;
    onSelect([...selected, { property, linkId: null }]);
    setNotice(
      contact
        ? "Interesse selecionado."
        : selected.length || secondaryOnly
          ? `${property.title} vinculado.`
          : `${property.title} é o imóvel principal.`,
    );
  }

  function promote(index: number) {
    const item = selected[index];
    if (unavailable || !item.property) return;
    onPromote?.(selectedPropertyKey(item));
    onSelect([item, ...selected.filter((_item, position) => position !== index)]);
    setNotice(`${item.property.title} é o imóvel principal.`);
  }

  function remove(index: number) {
    if (unavailable) return;
    const remaining = selected.filter((_item, position) => position !== index);
    if (!secondaryOnly && !contact && index === 0 && remaining.length && !remaining[0].property) {
      setNotice(
        "Promova um imóvel disponível ou remova os vínculos indisponíveis antes de retirar o principal.",
      );
      return;
    }
    onSelect(remaining);
    setNotice(
      !contact && !secondaryOnly && index === 0 && remaining[0]?.property
        ? `${remaining[0].property.title} assumiu como principal.`
        : "Vínculo removido.",
    );
  }

  const results = [
    ...new Map(
      (list.data?.pages.flatMap((page) => page.items) ?? []).map((item) => [item.id, item]),
    ).values(),
  ];
  const pending = list.isPending || search !== term.trim();

  return (
    <section
      className="col-span-full space-y-3 rounded-3xl border border-border bg-card/60 p-4"
      aria-label="Imóveis vinculados"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 className="text-sm font-semibold">
          {contact ? "Imóveis deste contato" : "Imóveis vinculados"}{" "}
          <span className="text-xs font-normal text-muted-foreground">(opcional)</span>
        </h3>
        <div className="flex items-center gap-3">
          <span className="text-xs tabular-nums text-muted-foreground" aria-live="polite">
            {selected.length > ATTENDANCE_PROPERTY_LIMIT
              ? `${selected.length} vínculos históricos`
              : `${selected.length}/${ATTENDANCE_PROPERTY_LIMIT}`}
          </span>
          <button
            type="button"
            aria-expanded={browsing}
            aria-controls={searchPanel}
            disabled={!browsing && (limit || unavailable)}
            className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-primary/10 px-3 text-xs font-semibold text-primary disabled:opacity-50"
            onClick={() => setBrowsing(!browsing)}
          >
            {!browsing && <Plus size={14} aria-hidden="true" />}
            {browsing ? "Fechar busca de imóveis" : "Adicionar imóvel"}
          </button>
        </div>
      </div>
      {limit && (
        <p className="text-xs text-muted-foreground">
          {selected.length > ATTENDANCE_PROPERTY_LIMIT
            ? "Remova vínculos até ficar com menos de cinco imóveis para adicionar outro."
            : "Limite de cinco imóveis. Remova um vínculo para liberar uma vaga."}
        </p>
      )}
      <p role="status" className={notice ? "text-xs text-muted-foreground" : "sr-only"}>
        {notice}
      </p>
      {editing && saved.isError && unresolved && (
        <PropertyReadError retry={() => void saved.refetch()}>
          Falha ao consultar os vínculos salvos.
        </PropertyReadError>
      )}
      {editing && saved.isPending && unresolved && (
        <p role="status" className="text-xs text-muted-foreground">
          Consultando vínculos salvos…
        </p>
      )}
      {secondaryOnly && selected.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Sem imóvel principal. Se quiser, escolha um dos imóveis vinculados.
        </p>
      )}
      {selected.length > 0 && (
        <ol className="grid gap-2 md:grid-cols-2">
          {selected.map((item, index) => {
            const label =
              [item.property?.title, item.property && propertyCodeLabel(item.property)]
                .filter(Boolean)
                .join(" · ") || `imóvel indisponível ${index + 1}`;
            return (
              <li key={selectedPropertyKey(item)}>
                <PropertyCard
                  property={item.property}
                  principal={!contact && !secondaryOnly && index === 0}
                >
                  {!contact && (secondaryOnly || index > 0) && item.property && (
                    <button
                      type="button"
                      aria-label={`Tornar principal ${label}`}
                      className={actionClass}
                      disabled={unavailable}
                      onClick={() => promote(index)}
                    >
                      Tornar principal
                    </button>
                  )}
                  {item.property && (
                    <button
                      type="button"
                      aria-label={`Ver semelhantes a ${label}`}
                      className={actionClass}
                      disabled={unavailable}
                      aria-controls={similarPanel}
                      onClick={() => {
                        setReferenceId(item.property!.id);
                        setSimilarOpen(true);
                      }}
                    >
                      Ver semelhantes
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`Remover ${label}`}
                    className={actionClass}
                    disabled={unavailable}
                    onClick={() => remove(index)}
                  >
                    Remover
                  </button>
                </PropertyCard>
              </li>
            );
          })}
        </ol>
      )}
      {browsing && (
        <div id={searchPanel} className="space-y-2 rounded-2xl border bg-background p-3">
          <label className="flex items-center gap-2 rounded-xl border px-3 focus-within:ring-2 focus-within:ring-ring">
            <Search size={16} aria-hidden="true" />
            <input
              ref={searchInput}
              className="min-h-11 min-w-0 flex-1 bg-transparent text-sm outline-none"
              aria-label="Buscar imóvel no catálogo"
              maxLength={120}
              placeholder="Código, tipo, bairro ou título"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
            />
          </label>
          {pending ? (
            <p role="status" className="text-xs text-muted-foreground">
              Buscando imóveis…
            </p>
          ) : list.isError && !results.length ? (
            <PropertyReadError retry={() => void list.refetch()}>
              Falha ao consultar os imóveis.
            </PropertyReadError>
          ) : results.length ? (
            <>
              <ul
                className="max-h-72 divide-y overflow-y-auto overscroll-y-contain"
                aria-label="Resultados da busca"
              >
                {results.map((property) => (
                  <li key={property.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold">
                        {[propertyCodeLabel(property), property.type ?? property.title]
                          .filter(Boolean)
                          .join(" — ")}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[property.district, property.city].filter(Boolean).join(" · ")}
                      </p>
                      {alternateCodeLabel(property) && (
                        <p className="text-xs text-teal-800 dark:text-teal-300">
                          {alternateCodeLabel(property)}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      className={actionClass}
                      aria-label={`Adicionar ${property.title} ${propertyCodeLabel(property)} ${property.district ?? property.city ?? ""}`.trim()}
                      disabled={unavailable || limit || selectedSet.has(property.id)}
                      onClick={() => add(property)}
                    >
                      {selectedSet.has(property.id) ? "Vinculado" : "Adicionar"}
                    </button>
                  </li>
                ))}
              </ul>
              {list.isFetchNextPageError && (
                <PropertyReadError retry={() => void list.fetchNextPage()}>
                  Falha ao carregar mais imóveis.
                </PropertyReadError>
              )}
              {list.hasNextPage && !list.isFetchNextPageError && (
                <button
                  type="button"
                  className={actionClass}
                  disabled={list.isFetchingNextPage}
                  onClick={() => void list.fetchNextPage()}
                >
                  {list.isFetchingNextPage ? "Carregando…" : "Carregar mais"}
                </button>
              )}
            </>
          ) : (
            <p role="status" className="text-xs text-muted-foreground">
              Nenhum imóvel encontrado nesta busca.
            </p>
          )}
        </div>
      )}
      {reference && (
        <div className="space-y-2 rounded-2xl border bg-muted/35 p-3">
          <button
            type="button"
            aria-expanded={similarOpen}
            aria-controls={similarPanel}
            className="min-h-10 text-left text-sm font-semibold"
            onClick={() => setSimilarOpen(!similarOpen)}
          >
            Semelhantes a{" "}
            {[propertyCodeLabel(reference), reference.title].filter(Boolean).join(" · ")}
          </button>
          {similarOpen && (
            <div id={similarPanel} className="grid gap-2 md:grid-cols-2">
              {similar.isError ? (
                <PropertyReadError retry={() => void similar.refetch()}>
                  Falha ao buscar semelhantes.
                </PropertyReadError>
              ) : similar.isPending ? (
                <p role="status" className="text-xs text-muted-foreground">
                  Buscando semelhantes…
                </p>
              ) : similar.data?.length ? (
                similar.data
                  .filter((property) => !selectedSet.has(property.id))
                  .map((property) => (
                    <PropertyCard key={property.id} property={property}>
                      <button
                        type="button"
                        aria-label={`Adicionar semelhante ${property.title} ${propertyCodeLabel(property)}`.trim()}
                        className={actionClass}
                        disabled={unavailable || limit}
                        onClick={() => add(property)}
                      >
                        Adicionar imóvel
                      </button>
                    </PropertyCard>
                  ))
              ) : (
                <p role="status" className="text-xs text-muted-foreground">
                  Nenhum semelhante disponível para incluir.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
