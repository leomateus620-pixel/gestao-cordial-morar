import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, ExternalLink } from "lucide-react";
import { formatArea } from "@/lib/imoveis/area-unit";
import { useSession } from "@/lib/auth-mock";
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
const brandNames = { cordial: "Cordial", morar: "Morar" } as const;

export function propertyCodeLabel(property: AttendanceProperty) {
  return [property.code, property.codeBrand && brandNames[property.codeBrand]]
    .filter(Boolean).join(" · ");
}

export function alternateCodeLabel(property: AttendanceProperty) {
  const { code, codeBrand, matchedCode, matchedBrand } = property;
  if (!matchedCode || !matchedBrand || (matchedCode === code && matchedBrand === codeBrand))
    return null;
  return `Encontrado pelo código ${matchedCode} da ${brandNames[matchedBrand]}`;
}

export function PropertyCard({
  property,
  principal,
  children,
}: {
  property: AttendanceProperty | null;
  principal?: boolean;
  children?: ReactNode;
}) {
  return (
    <article className="rounded-xl border border-border bg-card p-3 text-card-foreground">
      <div className="flex items-start gap-3">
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
          {principal && (
            <span className="mb-1 inline-flex rounded-full bg-teal-700/10 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:text-teal-300">
              Principal
            </span>
          )}
          <p className="break-words text-sm font-semibold leading-snug">
            {property?.title ?? "Imóvel indisponível"}
          </p>
          {property ? (
            <>
              <p className="text-xs text-muted-foreground">
                {[propertyCodeLabel(property), property.type !== property.title && property.type,
                  property.operation === "venda" ? "Venda" : "Locação"].filter(Boolean).join(" · ")}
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
      </div>
      {property && (
        <div className="mt-2 space-y-0.5 text-xs">
          <p>{[property.district, property.city].filter(Boolean).join(" · ")}</p>
          <p className="text-muted-foreground">
            {[
              formatArea(property.area, property.unit),
              property.rooms != null && `${property.rooms} quarto${property.rooms === 1 ? "" : "s"}`,
              property.parking != null && `${property.parking} vaga${property.parking === 1 ? "" : "s"}`,
            ].filter(Boolean).join(" · ")}
          </p>
          {!!property.reasons.length && (
            <p className="pt-1 text-teal-800 dark:text-teal-300">{property.reasons.join(" · ")}</p>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-3">
        {property && (
          <a
            className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-primary underline-offset-2 hover:underline"
            href={`/imoveis/${property.id}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir imóvel em nova aba <ExternalLink size={13} aria-hidden="true" />
          </a>
        )}
        {children}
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
  return (
    <section className="mt-3 space-y-2" aria-label="Imóveis vinculados">
      <h4 className="text-sm font-semibold">Imóveis vinculados{query.data?.length ? ` (${query.data.length})` : ""}</h4>
      {query.isError ? (
        <PropertyReadError retry={() => void query.refetch()}>
          Falha ao consultar os imóveis vinculados.
        </PropertyReadError>
      ) : query.isPending ? (
        <p role="status" className="text-xs text-muted-foreground">Consultando vínculos…</p>
      ) : query.data.length ? (
        query.data.map((link) => (
          <PropertyCard key={link.linkId} property={link.property} principal={link.role === "principal"} />
        ))
      ) : (
        <p className="text-xs text-muted-foreground">Nenhum imóvel vinculado.</p>
      )}
    </section>
  );
}
