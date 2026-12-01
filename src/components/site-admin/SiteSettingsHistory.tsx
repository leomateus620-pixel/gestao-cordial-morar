import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import type { SiteBrand } from "@/lib/cordial-site/brand";
import { getSitePanelHistory } from "@/lib/cordial-site/panel.functions";

export function SiteSettingsHistory({ brand }: { brand: SiteBrand }) {
  const load = useServerFn(getSitePanelHistory);
  const history = useQuery({
    queryKey: ["site-panel-history", brand],
    queryFn: () => load({ data: { brand } }),
  });
  return (
    <section aria-label="Publicações da configuração do site" className="space-y-2">
      <h3 className="text-sm font-semibold">Publicações da configuração do site</h3>
      {history.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Carregando publicações…
        </p>
      ) : history.isError ? (
        <p role="alert" className="text-sm">
          O histórico está indisponível.{" "}
          <button type="button" className="underline" onClick={() => void history.refetch()}>
            Tentar de novo
          </button>
        </p>
      ) : history.data.length ? (
        <ol className="space-y-2">
          {history.data.map((entry) => (
            <li key={entry.id} className="rounded-lg border p-3 text-sm">
              <p className="font-medium">
                <time dateTime={entry.when}>{new Date(entry.when).toLocaleString("pt-BR")}</time>
                {" · "}
                {entry.author}
              </p>
              <p className="mt-1 text-muted-foreground">
                {entry.changes.length
                  ? entry.changes.join(" · ")
                  : "Configuração do site atualizada"}
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhuma publicação registrada.</p>
      )}
    </section>
  );
}
