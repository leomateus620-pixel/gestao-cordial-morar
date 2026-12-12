import { useEffect, useState } from "react";
import { ArrowRight, Heart } from "lucide-react";
import { PropertyCard } from "./PropertyCard";
import { PageIntro } from "./PageIntro";
import { CardLink as SiteLink } from "./CardLink";
import { readFavorites } from "@/lib/cordial-site/favorites";
import { getSiteBrand } from "@/lib/cordial-site/brand";
import { useSiteBrand } from "@/lib/cordial-site/context";
import { sitePath } from "@/lib/cordial-site/site-path";
import type { PublicProperty } from "@/lib/cordial-site/contract";
import { loadSummaries } from "@/lib/cordial-site/data";
export function FavoritesPage() {
  const brand = useSiteBrand();
  const config = getSiteBrand(brand);
  const [items, setItems] = useState<PublicProperty[]>([]);
  const [missing, setMissing] = useState(0);
  const [pending, setPending] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [progress, setProgress] = useState({ read: 0, total: 0 });
  useEffect(() => {
    let active: AbortController | null = null;
    async function refresh() {
      active?.abort();
      const abort = new AbortController();
      active = abort;
      const ids = readFavorites(brand);
      setPending(true);
      setFailed(false);
      setMissing(0);
      setProgress({ read: 0, total: ids.length });
      setItems((old) => old.filter((item) => ids.includes(item.id)));
      const loaded: PublicProperty[] = [];
      let missingCount = 0;
      try {
        for (let offset = 0; offset < ids.length; offset += 20) {
          const result = await loadSummaries(ids.slice(offset, offset + 20), abort.signal, brand);
          if (abort.signal.aborted) return;
          loaded.push(...result.items);
          missingCount += result.missingIds.length;
          setItems([...loaded]);
          setMissing(missingCount);
          setProgress({ read: Math.min(offset + 20, ids.length), total: ids.length });
        }
        if (!ids.length) setItems([]);
      } catch {
        if (!abort.signal.aborted) setFailed(true);
      } finally {
        if (!abort.signal.aborted) setPending(false);
      }
    }
    const storage = (event: StorageEvent) => {
      if (!event.key || event.key === config.favoritesKey) void refresh();
    };
    void refresh();
    window.addEventListener(config.favoritesEvent, refresh);
    window.addEventListener("storage", storage);
    window.addEventListener(`${brand}:availability-refresh`, refresh);
    return () => {
      active?.abort();
      window.removeEventListener(config.favoritesEvent, refresh);
      window.removeEventListener("storage", storage);
      window.removeEventListener(`${brand}:availability-refresh`, refresh);
    };
  }, [brand, config, retry]);
  return (
    <div className="cs-container cs-content-page">
      <PageIntro
        eyebrow="Guardados por você"
        title={brand === "cordial" ? "Seus imóveis favoritos" : "Lugares que ficaram na memória."}
        description={
          brand === "cordial"
            ? "Os corações ficam neste navegador, entre visitas. Para enviar um conjunto a alguém, use Minha seleção."
            : "Seus favoritos ficam somente neste navegador, sem precisar de uma conta."
        }
      />
      {pending && (
        <p
          role="status"
          data-loading-favorites=""
          className={items.length ? "cs-sr-only" : "cs-state"}
        >
          {progress.total
            ? `Atualizando a disponibilidade… ${progress.read} de ${progress.total} favoritos consultados.`
            : "Consultando seus favoritos…"}
        </p>
      )}
      {failed && (
        <p className="cs-inline-state" role="alert">
          Não foi possível consultar todos os favoritos. Os itens já carregados continuam
          disponíveis.{" "}
          <button type="button" onClick={() => setRetry((value) => value + 1)}>
            Tentar novamente
          </button>
        </p>
      )}
      {missing > 0 && (
        <p role="status">
          {missing} {missing === 1 ? "favorito está indisponível" : "favoritos estão indisponíveis"}{" "}
          no catálogo atual.
        </p>
      )}
      {items.length > 0 ? (
        <div className="cs-property-grid" aria-busy={pending}>
          {items.map((property) => (
            <PropertyCard key={property.id} property={property} />
          ))}
        </div>
      ) : (
        !failed && (
          <div className="cs-state" data-no-favorites="" hidden={pending}>
            <Heart size={38} />
            <h2>
              {brand === "cordial"
                ? "Guarde o que combina com você."
                : "Uma seleção com o seu jeito."}
            </h2>
            <p>Toque no coração de um imóvel para encontrá-lo aqui na próxima visita.</p>
            <SiteLink className="cs-button" to={sitePath("/buscar", brand)}>
              Explorar imóveis <ArrowRight size={18} />
            </SiteLink>
          </div>
        )
      )}
    </div>
  );
}
