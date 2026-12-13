import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, ImageIcon } from "lucide-react";
import { useSession } from "@/lib/auth-mock";
import { readGoogleCreativeInventory } from "@/lib/ads/google-drafts.functions";
import { googleMetricValue } from "./google-metrics";

const statusLabels: Record<string, string> = {
  PAUSED: "Pausado",
  ENABLED: "Habilitado",
  ELIGIBLE: "Qualificado",
  NOT_ELIGIBLE: "Sem veiculação",
  APPROVED: "Aprovado",
  DISAPPROVED: "Reprovado",
  UNDER_REVIEW: "Em análise",
  PENDING: "Pendente",
};
const labels: Record<string, string> = {
  HEADLINE: "Título",
  LONG_HEADLINE: "Título longo",
  DESCRIPTION: "Descrição",
  MARKETING_IMAGE: "Imagem horizontal",
  SQUARE_MARKETING_IMAGE: "Imagem quadrada",
  LOGO: "Logotipo",
  BUSINESS_NAME: "Nome da empresa",
};

export function GoogleCreativeInventory({
  id,
  range,
  currency,
  showFinancial = false,
}: {
  showFinancial?: boolean;
  id: string;
  range: { since: string; until: string };
  currency: string | null;
}) {
  const session = useSession();
  const load = useServerFn(readGoogleCreativeInventory);
  const validRange =
    range.since <= range.until &&
    Date.parse(range.until) - Date.parse(range.since) <= 366 * 86400000;
  const query = useQuery({
    queryKey: [
      "marketing",
      "google-creatives",
      session?.id,
      session?.perfil,
      id,
      range,
      showFinancial,
    ],
    meta: { marketingSpend: showFinancial },
    enabled: validRange && Boolean(session) && session?.perfil !== "meta_reviewer",
    queryFn: ({ signal }) => load({ signal, data: { id, ...range, omitSpend: !showFinancial } }),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const result = query.data;
  const image = (resource: string) =>
    result?.images.find((item) => item.id === resource.split("/").at(-1));
  return (
    <section
      className="gads-surface grid gap-3 rounded-xl p-4"
      aria-label="Grupos e criativos Google"
    >
      <h3 className="flex items-center gap-2 font-semibold">
        <ImageIcon size={17} aria-hidden="true" />
        Grupos e criativos
      </h3>
      {!validRange && (
        <p className="text-sm">Selecione até 367 dias para consultar os criativos do Google.</p>
      )}
      {query.isLoading && (
        <p role="status" className="text-sm">
          Consultando os anúncios vinculados…
        </p>
      )}
      {query.isError && (
        <p role="alert" className="text-sm">
          Os criativos estão indisponíveis.{" "}
          <button type="button" className="underline" onClick={() => void query.refetch()}>
            Tentar novamente
          </button>
        </p>
      )}
      {query.isSuccess && !result?.groups.length && (
        <p className="text-sm text-muted-foreground">
          O Google não retornou grupos de anúncios para exibição.
        </p>
      )}
      {result?.groups.map((group) => (
        <details key={group.id} className="rounded-xl border bg-background/65">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3 text-sm font-semibold">
            <span>
              {group.name}{" "}
              <small className="ml-1 font-normal text-muted-foreground">
                {statusLabels[group.status ?? ""] ?? group.status}
              </small>
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <div className="grid gap-2 border-t p-3">
            {group.performance && (
              <CreativeMetrics
                values={group.performance}
                currency={currency}
                financial={showFinancial && result.financial}
              />
            )}
            {group.assets.map((asset) => (
              <div className="flex items-center gap-2 text-sm" key={asset.resource + asset.field}>
                {image(asset.resource)?.url && (
                  <img
                    className="size-10 rounded object-contain"
                    src={image(asset.resource)?.url || undefined}
                    alt=""
                    referrerPolicy="no-referrer"
                  />
                )}
                <span>{asset.text || labels[asset.field] || asset.field}</span>
                {asset.status && (
                  <span className="text-xs text-muted-foreground">
                    {statusLabels[asset.status] ?? asset.status}
                  </span>
                )}
              </div>
            ))}
            {group.ads.map((ad) => (
              <article key={ad.id} className="grid gap-2 rounded-lg border bg-card p-3 text-sm">
                <strong>{ad.headlines.join(" · ") || `Anúncio ${ad.id}`}</strong>
                {(ad.longHeadline || ad.descriptions.length > 0) && (
                  <p>{ad.longHeadline || ad.descriptions[0]}</p>
                )}
                {ad.target && (
                  <p className="break-all text-xs text-muted-foreground">{ad.target}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {[ad.status, ad.delivery, ad.policy]
                    .filter(Boolean)
                    .map((value) => statusLabels[value!] ?? value)
                    .join(" · ")}
                </p>
                {(ad.landscape.length > 0 || ad.square.length > 0) && (
                  <div className="flex flex-wrap gap-2">
                    {[...new Set([...ad.landscape, ...ad.square])].map(
                      (resource) =>
                        image(resource)?.url && (
                          <img
                            key={resource}
                            className="h-16 w-24 rounded object-contain"
                            src={image(resource)?.url || undefined}
                            alt="Imagem do criativo"
                            referrerPolicy="no-referrer"
                          />
                        ),
                    )}
                  </div>
                )}
                <CreativeMetrics
                  values={ad}
                  currency={currency}
                  financial={showFinancial && result.financial}
                />
              </article>
            ))}
          </div>
        </details>
      ))}
    </section>
  );
}

function CreativeMetrics({
  values,
  currency,
  financial,
}: {
  values: {
    impressions: string | null;
    clicks: string | null;
    conversions: string | null;
    spend: string | null;
  };
  currency: string | null;
  financial: boolean;
}) {
  const fields = [
    ["Impressões", values.impressions, false],
    ["Cliques", values.clicks, false],
    ["Conversões", values.conversions, false],
    ...(financial ? [["Gasto", values.spend, true] as const] : []),
  ] as const;
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
      {fields.map(([label, value, money]) => (
        <div key={label}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-semibold">{googleMetricValue(value, currency, money)}</dd>
        </div>
      ))}
    </dl>
  );
}
