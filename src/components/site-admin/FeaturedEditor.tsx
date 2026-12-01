import { useDeferredValue, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, GripVertical, Plus, Search, X } from "lucide-react";
import type { PublicProperty, SiteSettings } from "@/lib/cordial-site/contract";
import type { SiteBrand } from "@/lib/cordial-site/brand";
import { HOME_FEATURED_LIMIT } from "@/lib/cordial-site/home-selection";
import { findSitePanelProperties } from "@/lib/cordial-site/panel.functions";
import { mediaPath, priceLabel } from "@/lib/cordial-site/presentation";

const input = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm";
const control =
  "inline-flex min-h-9 items-center gap-1 rounded-md border px-2 py-1.5 disabled:opacity-40";
export type PropertyOption = {
  public_id: string;
  public_reference: string | null;
  tipo: string | null;
  cidade: string | null;
  bairro: string | null;
};

function PropertySummary({ property, brand }: { property: PublicProperty; brand: SiteBrand }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      {property.cover && (
        <img
          className="size-12 shrink-0 rounded-md object-cover"
          src={mediaPath(property.cover, "thumb", brand)}
          alt=""
          width={48}
          height={48}
          loading="lazy"
        />
      )}
      <div className="min-w-0">
        <p className="font-medium">
          {property.reference} · {property.type ?? "Imóvel"}
        </p>
        <p className="text-xs text-muted-foreground">
          {[
            property.district,
            property.city,
            property.operation === "venda" ? "Venda" : "Aluguel",
            priceLabel(property),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
    </div>
  );
}

const slotsOf = (ids: SiteSettings["featuredPropertyIds"]) =>
  Array.from({ length: HOME_FEATURED_LIMIT }, (_, i) => ids[i] ?? null);

export function FeaturedEditor({
  brand,
  values,
  setValues,
}: {
  brand: SiteBrand;
  values: SiteSettings;
  setValues: Dispatch<SetStateAction<SiteSettings>>;
}) {
  const find = useServerFn(findSitePanelProperties);
  const [term, setTerm] = useState("");
  const [dragged, setDragged] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const grips = useRef<Array<HTMLButtonElement | null>>([]);
  const q = useDeferredValue(term.trim());
  const ids = [
    ...new Set(
      [...slotsOf(values.featuredPropertyIds), values.heroPropertyId].filter(
        (id): id is string => id !== null,
      ),
    ),
  ].sort();
  const selected = useQuery({
    queryKey: ["site-panel-properties", brand, ids],
    queryFn: () => find({ data: { brand, ids, q: "" } }),
    enabled: ids.length > 0,
    refetchInterval: 45_000,
  });
  const matches = useQuery({
    queryKey: ["site-panel-find", brand, q],
    queryFn: () => find({ data: { brand, q, ids: [] } }),
    enabled: q.length > 0,
  });
  const byId = new Map([...(selected.data ?? []), ...(matches.data ?? [])].map((p) => [p.id, p]));
  const slots = slotsOf(values.featuredPropertyIds);
  const vacancy = slots.findIndex(
    (id) => id === null || (selected.isSuccess && !selected.isFetching && !byId.has(id)),
  );
  const manual = values.featuredMode === "editorial";
  const change = (edit: (slots: (string | null)[]) => (string | null)[]) =>
    setValues((v) => {
      const next = edit(slotsOf(v.featuredPropertyIds));
      const historic = v.featuredPropertyIds
        .slice(HOME_FEATURED_LIMIT)
        .filter((id) => !next.includes(id));
      return { ...v, featuredPropertyIds: [...next, ...historic] };
    });
  const move = (from: number, to: number) => {
    if (!manual || from === to || to < 0 || to >= HOME_FEATURED_LIMIT) return;
    change((current) => {
      const next = [...current];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
    setNotice(`Imóvel movido da posição ${from + 1} para ${to + 1}.`);
  };
  return (
    <div className="space-y-5">
      <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
        <legend className="mb-2 text-sm font-semibold">Como escolher os destaques</legend>
        {(["editorial", "recentes"] as const).map((mode) => (
          <label
            key={mode}
            className="flex cursor-pointer items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm"
          >
            <input
              type="radio"
              name={`featured-${brand}`}
              checked={values.featuredMode === mode}
              onChange={() => setValues((v) => ({ ...v, featuredMode: mode }))}
            />
            {mode === "editorial" ? "Seleção da equipe" : "Seleção automática"}
          </label>
        ))}
      </fieldset>
      {!manual && (
        <p className="text-sm text-muted-foreground">
          A rotação semanal prioriza imóveis elegíveis com capa. Sem uma seleção semanal, o site usa
          os imóveis mais recentes.
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-label="Cinco posições dos destaques" className="space-y-2">
          <h3 className="text-sm font-semibold">Posições da seleção da equipe</h3>
          <ol className="space-y-2">
            {slots.map((id, index) => (
              <li
                key={index}
                className="flex min-h-16 flex-wrap items-center gap-2 rounded-lg border bg-card p-2 text-sm"
                onDragOver={(event) => {
                  if (manual && dragged !== null) event.preventDefault();
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dragged !== null) move(dragged, index);
                  setDragged(null);
                }}
              >
                <span className="w-5 text-center font-semibold tabular-nums">{index + 1}</span>
                {id && byId.get(id) ? (
                  <PropertySummary property={byId.get(id)!} brand={brand} />
                ) : (
                  <p className="mr-auto text-muted-foreground">
                    {id && selected.isFetching
                      ? "Consultando imóvel…"
                      : id && selected.isError
                        ? "Não foi possível confirmar esta posição"
                        : id
                          ? "Vaga · imóvel indisponível"
                          : "Posição livre"}
                  </p>
                )}
                {manual && id && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      draggable
                      ref={(element) => {
                        grips.current[index] = element;
                      }}
                      className={`${control} cursor-grab`}
                      aria-label={`Mover destaque da posição ${index + 1}`}
                      title="Arraste ou use as setas para mover"
                      onDragStart={(event) => {
                        setDragged(index);
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", String(index));
                      }}
                      onDragEnd={() => setDragged(null)}
                      onKeyDown={(event) => {
                        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                        event.preventDefault();
                        const to = index + (event.key === "ArrowUp" ? -1 : 1);
                        move(index, to);
                        requestAnimationFrame(() => grips.current[to]?.focus());
                      }}
                    >
                      <GripVertical size={16} />
                    </button>
                    <button
                      type="button"
                      className={control}
                      disabled={index === 0}
                      aria-label={`Subir destaque ${index + 1}`}
                      onClick={() => move(index, index - 1)}
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      type="button"
                      className={control}
                      disabled={index === HOME_FEATURED_LIMIT - 1}
                      aria-label={`Descer destaque ${index + 1}`}
                      onClick={() => move(index, index + 1)}
                    >
                      <ArrowDown size={16} />
                    </button>
                    <button
                      type="button"
                      className={control}
                      aria-label={`Remover destaque ${index + 1}`}
                      onClick={() =>
                        change((items) => items.map((p, i) => (i === index ? null : p)))
                      }
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ol>
          <p aria-live="polite" className="sr-only">
            {notice}
          </p>
          {values.featuredPropertyIds.length > HOME_FEATURED_LIMIT && (
            <p className="text-xs text-muted-foreground">
              A seleção antiga foi preservada. O site usa somente as posições de 1 a 5.
            </p>
          )}
        </section>
        <section className="space-y-3">
          <label className="block space-y-1 text-sm font-semibold">
            Buscar imóvel publicado
            <span className="relative block">
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-2.5 text-muted-foreground"
              />
              <input
                className={`${input} pl-9 font-normal`}
                placeholder="Código, endereço ou bairro"
                value={term}
                maxLength={100}
                onChange={(event) => setTerm(event.target.value)}
              />
            </span>
          </label>
          {q && matches.isFetching && (
            <p role="status" className="text-sm text-muted-foreground">
              Buscando imóveis…
            </p>
          )}
          {q && matches.isError && (
            <p role="alert" className="text-sm">
              Não foi possível buscar imóveis.{" "}
              <button type="button" className="underline" onClick={() => void matches.refetch()}>
                Tentar de novo
              </button>
            </p>
          )}
          {q && !matches.isFetching && !matches.isError && !matches.data?.length && (
            <p className="text-sm text-muted-foreground">
              Nenhum imóvel publicado com capa corresponde à busca.
            </p>
          )}
          {q && (
            <ul className="max-h-80 space-y-2 overflow-y-auto">
              {(matches.data ?? []).map((p) => (
                <li
                  key={p.id}
                  className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2 text-sm"
                >
                  <PropertySummary property={p} brand={brand} />
                  <div className="flex flex-wrap gap-1">
                    {manual && (
                      <button
                        type="button"
                        className={control}
                        disabled={vacancy < 0 || slots.includes(p.id)}
                        aria-label={`Adicionar ${p.reference} aos destaques`}
                        onClick={() =>
                          change((items) =>
                            items.map((id, index) => (index === vacancy ? p.id : id)),
                          )
                        }
                      >
                        <Plus size={15} /> Destaque
                      </button>
                    )}
                    <button
                      type="button"
                      className={control}
                      disabled={values.heroPropertyId === p.id}
                      aria-label={`Usar ${p.reference} como capa principal`}
                      onClick={() => setValues((v) => ({ ...v, heroPropertyId: p.id }))}
                    >
                      Capa principal
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <section className="rounded-lg border bg-card p-3 text-sm">
        <h3 className="mb-2 font-semibold">Capa principal da página inicial</h3>
        <p className="mb-2 text-xs text-muted-foreground">
          O Imóvel da semana aprovado tem prioridade. Esta capa aparece nas semanas sem uma vitrine
          aprovada.
        </p>
        {values.heroPropertyId && byId.has(values.heroPropertyId) ? (
          <PropertySummary property={byId.get(values.heroPropertyId)!} brand={brand} />
        ) : (
          <p className="text-muted-foreground">
            {values.heroPropertyId ? "Capa selecionada indisponível." : "Capa automática."}
          </p>
        )}
        {values.heroPropertyId && (
          <button
            type="button"
            className={`${control} mt-2`}
            onClick={() => setValues((v) => ({ ...v, heroPropertyId: null }))}
          >
            Usar capa automática
          </button>
        )}
      </section>
    </div>
  );
}
