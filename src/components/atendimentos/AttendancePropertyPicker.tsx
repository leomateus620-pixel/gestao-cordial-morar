import { useEffect, useId, useRef, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Search } from "lucide-react";
import { PropertyCard, PropertyReadError } from "./AttendancePropertyCards";
import {
  getAttendanceProperties,
  type AttendanceProperty,
  type AttendancePropertyLink,
} from "@/lib/attendances/property-options.functions";
import type { AtendimentoFinalidade, ImobiliariaAtendimento } from "@/types/atendimento";
import { useSession } from "@/lib/auth-mock";

export type PropertyDraft = { removed: string[]; added: AttendanceProperty[] };

type Props = {
  agency: ImobiliariaAtendimento;
  purpose: AtendimentoFinalidade;
  id: string;
  editing: boolean;
  originalContext: boolean;
  historicalLabel: string;
  saved: UseQueryResult<AttendancePropertyLink[], Error>;
  draft: PropertyDraft;
  onDraft: (draft: PropertyDraft) => void;
  onPrimary: (property: AttendanceProperty | null) => boolean;
};
export default function AttendancePropertyPicker({
  agency,
  purpose,
  id,
  editing,
  originalContext,
  historicalLabel,
  saved,
  draft,
  onDraft,
  onPrimary,
}: Props) {
  const user = useSession();
  const [term, setTerm] = useState("");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(true);
  const [browsing, setBrowsing] = useState(!id);
  const primaryHeading = useRef<HTMLHeadingElement>(null);
  const trayId = useId();
  useEffect(() => {
    const timer = setTimeout(() => setSearch(term.trim()), 220);
    return () => clearTimeout(timer);
  }, [term]);
  const scope = [user?.id, user?.perfil, agency, purpose];
  const list = useQuery({
    queryKey: ["attendance-property-search", ...scope, search],
    queryFn: () =>
      getAttendanceProperties({ data: { mode: "search", agency, purpose, term: search } }),
    enabled: !!user && browsing,
    gcTime: 0,
    retry: false,
  });
  const catalogId = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id);
  const primary = useQuery({
    queryKey: ["attendance-property", ...scope, id],
    queryFn: () => getAttendanceProperties({ data: { mode: "property", agency, purpose, id } }),
    enabled: !!user && catalogId,
    gcTime: 0,
    retry: false,
  });
  const similar = useQuery({
    queryKey: ["attendance-property-similar", ...scope, id],
    queryFn: () => getAttendanceProperties({ data: { mode: "similar", agency, purpose, id } }),
    enabled: !!user && catalogId && expanded,
    gcTime: 0,
    retry: false,
  });
  const links = (saved.isError ? [] : (saved.data ?? [])).filter(
    (l) => !draft.removed.includes(l.linkId),
  );
  const count = links.length + draft.added.length;
  const selectedIds = new Set([
    ...links.map((l) => l.property?.id),
    ...draft.added.map((p) => p.id),
  ]);
  const suggestions = (similar.data ?? []).filter((p) => !selectedIds.has(p.id));
  const waitForLinks = editing && (!saved.data || saved.isError);
  function choose(property: AttendanceProperty | null) {
    if (onPrimary(property)) {
      setExpanded(true);
      setBrowsing(!property);
      primaryHeading.current?.focus({ preventScroll: true });
      setTerm("");
      setSearch("");
    }
  }
  return (
    <section
      className="col-span-full rounded-3xl border border-border bg-card/60 p-4"
      aria-label="Imóveis do atendimento"
    >
      <div
        className={
          id ? "grid items-start gap-4 md:grid-cols-[minmax(0,4fr)_minmax(0,6fr)]" : "space-y-2"
        }
      >
        <div className="min-w-0 space-y-2">
          <h3 ref={primaryHeading} tabIndex={-1} className="text-sm font-semibold">
            Imóvel principal{" "}
            <span className="text-xs font-normal text-muted-foreground">(opcional)</span>
          </h3>
          {!id && editing && saved.isError && (
            <PropertyReadError retry={() => void saved.refetch()}>
              Falha ao carregar vínculos salvos.
            </PropertyReadError>
          )}
          {id &&
            (primary.isError ? (
              <PropertyReadError retry={() => void primary.refetch()}>
                Falha ao consultar o imóvel principal.
              </PropertyReadError>
            ) : primary.data?.[0] ? (
              <PropertyCard property={primary.data[0]} />
            ) : (
              <p role="status" className="text-sm text-muted-foreground">
                {!catalogId
                  ? historicalLabel || "Vínculo anterior ao catálogo atual"
                  : primary.isPending
                    ? "Carregando imóvel…"
                    : "Imóvel vinculado indisponível para consulta."}
              </p>
            ))}
          {id && (
            <div className="flex flex-wrap gap-3 text-xs font-semibold text-primary">
              <button
                type="button"
                className="min-h-10"
                aria-expanded={browsing}
                onClick={() => setBrowsing(!browsing)}
              >
                Trocar imóvel
              </button>
              <button type="button" className="min-h-10" onClick={() => choose(null)}>
                Desvincular
              </button>
            </div>
          )}
          {browsing && (
            <div className="space-y-2">
              <label className="flex items-center gap-2 rounded-xl border bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
                <Search size={16} aria-hidden="true" />
                <input
                  className="min-h-11 min-w-0 flex-1 bg-transparent text-sm outline-none"
                  aria-label="Buscar imóvel no catálogo"
                  maxLength={120}
                  placeholder="Código, tipo, bairro ou título"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                />
              </label>
              {list.isError ? (
                <PropertyReadError retry={() => void list.refetch()}>
                  Falha ao consultar os imóveis.
                </PropertyReadError>
              ) : list.isPending || search !== term.trim() ? (
                <p role="status" className="text-xs text-muted-foreground">
                  Buscando imóveis…
                </p>
              ) : list.data?.length ? (
                <select
                  aria-label="Escolher imóvel principal"
                  className="min-h-11 w-full rounded-xl border bg-background px-2 text-sm"
                  value=""
                  onChange={(e) => {
                    const item = list.data.find((p) => p.id === e.target.value);
                    if (item) choose(item);
                  }}
                >
                  <option value="">Escolher no catálogo</option>
                  {list.data.map((p) => (
                    <option key={p.id} value={p.id}>
                      {[p.code, p.title, p.district || p.city].filter(Boolean).join(" · ")}
                    </option>
                  ))}
                </select>
              ) : (
                <p role="status" className="text-xs text-muted-foreground">
                  Nenhum imóvel encontrado nesta busca.
                </p>
              )}
            </div>
          )}
        </div>
        {(id || count > 0) && (
          <div className="min-w-0 rounded-2xl border bg-muted/35 p-3">
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={trayId}
              onClick={() => setExpanded(!expanded)}
              className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg text-left text-sm font-semibold"
            >
              Imóveis semelhantes{" "}
              <span className="ml-auto text-xs text-muted-foreground" aria-live="polite">
                {count}/5 vinculados
              </span>
              <ChevronDown size={16} className={expanded ? "rotate-180" : ""} />
            </button>
            <div
              id={trayId}
              inert={!expanded}
              className="grid motion-safe:transition-[grid-template-rows] motion-safe:duration-150"
              style={{ gridTemplateRows: expanded ? "1fr" : "0fr" }}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="max-h-[55dvh] space-y-2 overflow-y-auto overscroll-y-contain p-1">
                  {editing && saved.isError && (
                    <PropertyReadError retry={() => void saved.refetch()}>
                      Falha ao consultar os vínculos salvos.
                    </PropertyReadError>
                  )}
                  {editing && saved.isPending && (
                    <p role="status" className="text-xs">
                      Consultando vínculos salvos…
                    </p>
                  )}
                  {links.map((l) => (
                    <PropertyCard
                      key={l.linkId}
                      property={l.property}
                      selected
                      onToggle={() => onDraft({ ...draft, removed: [...draft.removed, l.linkId] })}
                    />
                  ))}
                  {draft.added.map((p) => (
                    <PropertyCard
                      key={p.id}
                      property={p}
                      selected
                      onToggle={() =>
                        onDraft({ ...draft, added: draft.added.filter((item) => item.id !== p.id) })
                      }
                    />
                  ))}
                  {similar.isError ? (
                    <PropertyReadError retry={() => void similar.refetch()}>
                      Falha ao buscar semelhantes.
                    </PropertyReadError>
                  ) : catalogId && similar.isPending ? (
                    <p role="status" className="text-xs text-muted-foreground">
                      Buscando semelhantes…
                    </p>
                  ) : (
                    !suggestions.length && (
                      <p role="status" className="text-xs text-muted-foreground">
                        {count
                          ? "Nenhuma outra sugestão nesta busca."
                          : "Nenhuma alternativa compatível."}
                      </p>
                    )
                  )}
                  {!waitForLinks &&
                    suggestions.map((p) => (
                      <PropertyCard
                        key={p.id}
                        property={p}
                        disabled={count >= 5}
                        onToggle={() => {
                          const removed =
                            originalContext && saved.data?.find((l) => l.property?.id === p.id);
                          onDraft(
                            removed
                              ? {
                                  ...draft,
                                  removed: draft.removed.filter((k) => k !== removed.linkId),
                                }
                              : { ...draft, added: [...draft.added, p] },
                          );
                        }}
                      />
                    ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
