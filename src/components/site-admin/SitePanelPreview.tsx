import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Monitor, Smartphone } from "lucide-react";
import type { SiteBrand } from "@/lib/cordial-site/brand";
import { defaultSearch, type SiteBootstrap, type SiteSettings } from "@/lib/cordial-site/contract";
import { loadBootstrap, loadCatalog, loadDetail } from "@/lib/cordial-site/data";
import { loadHome } from "@/lib/cordial-site/home-loader";
import { HomePage } from "@/components/cordial-site/HomePage";
import { DetailPage } from "@/components/cordial-site/DetailPage";
import { ResultsPage } from "@/components/cordial-site/ResultsPage";
import { SiteShell } from "@/components/cordial-site/SiteShell";
import sharedStyles from "@/components/cordial-site/site.css?url";
import morarStyles from "@/components/cordial-site/morar.css?url";

type Surface = "home" | "results" | "detail";
const controls =
  "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm aria-pressed:bg-primary/10 aria-pressed:text-primary";

export function SitePanelPreview({
  brand,
  settings,
}: {
  brand: SiteBrand;
  settings: SiteSettings;
}) {
  const [surface, setSurface] = useState<Surface>("home");
  const [operation, setOperation] = useState<"venda" | "aluguel">("venda");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [loaded, setLoaded] = useState<{ shell: SiteBootstrap; content: ReactNode } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoaded(null);
    setFailed(false);
    const request = async () => {
      const bootstrap = await loadBootstrap(signal, brand);
      if (!bootstrap.available) throw new Error("Prévia indisponível");
      const shell = { ...bootstrap, settings, indexable: false };
      if (surface === "home") {
        return {
          shell,
          content: <HomePage {...loadHome(Promise.resolve(settings), signal, brand)} />,
        };
      }
      const search = {
        ...defaultSearch,
        finalidade: operation,
        ordem: settings.searchDefaultOrder,
      };
      const catalog = await loadCatalog(search, signal, brand);
      if (surface === "results") {
        return { shell, content: <ResultsPage search={search} result={catalog} /> };
      }
      const id = catalog.items[0]?.id;
      const property = id ? await loadDetail(id, signal, brand) : null;
      return {
        shell,
        content: property ? (
          <DetailPage property={property} />
        ) : (
          <p className="cs-container">Nenhum imóvel publicado para mostrar nesta prévia.</p>
        ),
      };
    };
    void request().then(
      (result) => {
        if (!signal.aborted) setLoaded(result);
      },
      () => {
        if (!signal.aborted) setFailed(true);
      },
    );
    return () => controller.abort();
  }, [brand, operation, settings, surface]);

  const inlineShell = useMemo(() => {
    const urls = brand === "morar" ? [sharedStyles, morarStyles] : [sharedStyles];
    const sheets = urls.map((href) => `<link rel="stylesheet" href="${href}">`).join("");
    return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${sheets}<style>body{margin:0}</style></head><body><div id="preview-root"></div></body></html>`;
  }, [brand]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2" aria-label="Controles da prévia">
        <label className="text-sm">
          <span className="sr-only">Página da prévia</span>
          <select
            className="rounded-md border bg-background px-2 py-1.5"
            value={surface}
            onChange={(e) => setSurface(e.target.value as Surface)}
          >
            <option value="home">Página inicial</option>
            <option value="results">Resultados da busca</option>
            <option value="detail">Página do imóvel</option>
          </select>
        </label>
        {surface !== "home" && (
          <label className="text-sm">
            <span className="sr-only">Finalidade da prévia</span>
            <select
              className="rounded-md border bg-background px-2 py-1.5"
              value={operation}
              onChange={(e) => setOperation(e.target.value as typeof operation)}
            >
              <option value="venda">Compra</option>
              <option value="aluguel">Aluguel</option>
            </select>
          </label>
        )}
        <button
          type="button"
          className={controls}
          aria-pressed={device === "desktop"}
          onClick={() => setDevice("desktop")}
        >
          <Monitor size={16} /> Desktop
        </button>
        <button
          type="button"
          className={controls}
          aria-pressed={device === "mobile"}
          onClick={() => setDevice("mobile")}
        >
          <Smartphone size={16} /> Celular
        </button>
      </div>
      {failed && (
        <p role="alert" className="text-sm">
          Não foi possível carregar a prévia com as ofertas publicadas.
        </p>
      )}
      {!failed && !loaded && (
        <p role="status" className="text-sm text-muted-foreground">
          Carregando a prévia…
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border bg-muted/50 p-2">
        <iframe
          title={`Prévia ${brand === "cordial" ? "Cordial" : "Morar"} em ${device === "desktop" ? "desktop" : "celular"}`}
          key={brand}
          srcDoc={inlineShell}
          sandbox="allow-same-origin"
          className={`mx-auto box-content block h-[min(66vh,680px)] max-w-none rounded-md border bg-white ${device === "mobile" ? "w-[390px]" : "w-full min-w-[1000px]"}`}
          onLoad={(event) =>
            setContainer(
              event.currentTarget.contentDocument?.querySelector<HTMLDivElement>("#preview-root") ??
                null,
            )
          }
        />
      </div>
      {container &&
        loaded &&
        createPortal(
          <div
            onClickCapture={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
            onSubmitCapture={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
          >
            <SiteShell brand={brand} data={loaded.shell} preview>
              {loaded.content}
            </SiteShell>
          </div>,
          container,
        )}
    </div>
  );
}
