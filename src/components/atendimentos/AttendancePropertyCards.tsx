import { useQuery } from "@tanstack/react-query";
import { Building2, Check, ExternalLink, Plus, X } from "lucide-react";
import { useSession } from "@/lib/auth-mock";
import { cn } from "@/lib/utils";
import {
  getAttendancePropertyLinks,
  type AttendanceProperty,
} from "@/lib/attendances/property-options.functions";

export function useAttendancePropertyLinks(
  id: string | undefined,
  version: string | undefined,
  enabled: boolean,
) {
  const user = useSession();
  return useQuery({
    queryKey: ["attendance-property-links", user?.id, user?.perfil, id, version],
    queryFn: () => getAttendancePropertyLinks({ data: id! }),
    enabled: Boolean(id && user && enabled),
    gcTime: 0,
    retry: false,
  });
}
const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});
const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
export function PropertyCard({
  property,
  selected,
  onToggle,
  disabled,
}: {
  property: AttendanceProperty | null;
  selected?: boolean;
  onToggle?: () => void;
  disabled?: boolean;
}) {
  const name = property?.title ?? "Alternativa indisponível";
  const action = selected ? "Remover" : "Selecionar";
  return (
    <article
      className={cn(
        "rounded-xl border bg-card p-2.5 text-card-foreground",
        selected ? "border-teal-700" : "border-border",
      )}
    >
      <div className="flex items-start gap-2.5">
        <div className="grid h-16 w-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
          {property?.cover ? (
            <img
              src={property.cover}
              alt=""
              width={80}
              height={64}
              loading="lazy"
              className="size-full object-cover"
            />
          ) : (
            <Building2 size={20} aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-semibold leading-snug">{name}</p>
          {property ? (
            <>
              <p className="text-xs text-muted-foreground">
                {property.code && `Cód. ${property.code} · `}
                {property.operation === "venda" ? "Venda" : "Locação"}
              </p>
              <p className="text-sm font-semibold">
                {property.price == null
                  ? "Valor sob consulta"
                  : `${money.format(property.price)}${property.operation === "aluguel" ? "/mês" : ""}`}
              </p>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              Vínculo salvo. Os dados do imóvel estão indisponíveis para consulta.
            </p>
          )}
        </div>
        {selected && <Check className="size-4 shrink-0 text-teal-700" aria-label="Selecionada" />}
      </div>
      {property && (
        <div className="mt-2 space-y-0.5 text-xs">
          <p>{[property.district, property.city].filter(Boolean).join(" · ")}</p>
          <p className="text-muted-foreground">
            {[
              property.area != null && `${number.format(property.area)} ${property.unit}`,
              property.rooms != null &&
                `${property.rooms} quarto${property.rooms === 1 ? "" : "s"}`,
              property.parking != null &&
                `${property.parking} vaga${property.parking === 1 ? "" : "s"}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {!!property.reasons.length && (
            <p className="pt-1 text-teal-800 dark:text-teal-300">{property.reasons.join(" · ")}</p>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        {property && (
          <a
            className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-primary underline-offset-2 hover:underline"
            href={`/imoveis/${property.id}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Abrir ficha de ${name} em nova aba`}
          >
            Abrir ficha <ExternalLink size={13} />
          </a>
        )}
        {onToggle && (
          <button
            type="button"
            aria-label={`${action} ${name}`}
            disabled={disabled}
            onClick={onToggle}
            className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-primary hover:bg-muted disabled:opacity-50"
          >
            {selected ? <X size={15} /> : <Plus size={15} />}
            {action}
          </button>
        )}
      </div>
    </article>
  );
}
export function PropertyReadError({ children, retry }: { children: string; retry: () => void }) {
  return (
    <p role="alert" className="text-xs text-destructive">
      {children}{" "}
      <button type="button" onClick={retry} className="min-h-9 font-semibold underline">
        Tentar novamente
      </button>
    </p>
  );
}
export function SavedAttendanceProperties({ id, version }: { id: string; version: string }) {
  const query = useAttendancePropertyLinks(id, version, true);
  if (query.isError)
    return (
      <PropertyReadError retry={() => void query.refetch()}>
        Falha ao consultar as alternativas.
      </PropertyReadError>
    );
  if (query.isPending)
    return (
      <p role="status" className="mt-2 text-xs text-muted-foreground">
        Consultando alternativas…
      </p>
    );
  if (!query.data.length) return null;
  return (
    <section className="mt-3 space-y-2" aria-label="Alternativas vinculadas">
      <h4 className="text-sm font-semibold">Alternativas vinculadas ({query.data.length})</h4>
      {query.data.map((link) => (
        <PropertyCard key={link.linkId} property={link.property} selected />
      ))}
    </section>
  );
}
