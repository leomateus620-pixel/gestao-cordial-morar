import { useEffect, useRef, useState } from "react";
import { Search, House, KeyRound, SlidersHorizontal } from "lucide-react";
import { useSite, useSiteBrand } from "@/lib/cordial-site/context";
import { morarLocations } from "@/lib/cordial-site/morar-search";
import { allowedTypes, requestedSiteSearch } from "@/lib/cordial-site/search-settings";
import { sitePath } from "@/lib/cordial-site/presentation";
import { defaultSearch, type SiteSearch } from "@/lib/cordial-site/contract";
import { CatalogSearchForm } from "./CatalogSearchForm";
import { measureAudienceAction } from "@/lib/site-audience/client";
import { SiteLink } from "./SiteShell";

// A real GET on the public host before the router loads. Keep an in-progress
// native interaction intact and transfer the exact criteria to the enhanced form.
export function HomeSearch() {
  const brand = useSiteBrand();
  const { facets, settings } = useSite();
  const types = {
    venda: new Set(allowedTypes(facets.types, "venda", settings)),
    aluguel: new Set(allowedTypes(facets.types, "aluguel", settings)),
  };
  const rent = brand === "morar";
  const form = useRef<HTMLFormElement>(null);
  const [enhanced, setEnhanced] = useState<Partial<SiteSearch> | null>(null);
  useEffect(() => {
    const node = form.current;
    if (!node) return;
    const upgrade = () => {
      if (node.contains(document.activeElement)) return;
      try {
        const input = Object.fromEntries(new window.FormData(node));
        const parsed = requestedSiteSearch(input);
        setEnhanced({ ...parsed, ordem: parsed.ordem ?? "recentes" });
      } catch {
        // Keep the native constraints and invalid input visible.
      }
    };
    const onBlur = () => requestAnimationFrame(upgrade);
    node.addEventListener("focusout", onBlur);
    upgrade();
    return () => node.removeEventListener("focusout", onBlur);
  }, []);
  if (enhanced) return <CatalogSearchForm brand={brand} compact home initial={enhanced} />;
  return (
    <form
      className="hs-form"
      ref={form}
      method="get"
      action="buscar"
      data-site-search={brand}
      data-defaults={JSON.stringify({ ...defaultSearch, ordem: undefined })}
      onSubmit={() => measureAudienceAction(brand, { kind: "search", placement: "home" })}
    >
      <div className="hs-purpose">
        {(rent ? ["aluguel", "venda"] : ["venda", "aluguel"]).map((op, i) => (
          <label key={op}>
            <input type="radio" name="finalidade" value={op} defaultChecked={!i} />
            {op === "venda" ? <House size={18} /> : <KeyRound size={18} />}
            {op === "venda" ? "Comprar" : "Alugar"}
          </label>
        ))}
      </div>
      <div className="hs-grid">
        <label className="cs-field">
          <span>Localização</span>
          <select name="regiao" aria-label="Cidade ou bairro">
            <option value="">Cidade ou bairro</option>
            {morarLocations(facets).map((option) => (
              <option key={option.key} value={option.city + "|" + option.district}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="cs-field">
          <span>Tipo de imóvel</span>
          <select name="tipo">
            <option value="">Todos os tipos</option>
            {facets.types.map((item) => (
              <option
                key={item.value}
                data-venda={types.venda.has(item)}
                data-aluguel={types.aluguel.has(item)}
              >
                {item.value}
              </option>
            ))}
          </select>
        </label>
        <label className="cs-field">
          <span>Valor máximo</span>
          <input
            type="number"
            name="precoMax"
            min="0"
            max="1000000000000"
            step="0.01"
            placeholder="R$"
          />
        </label>
        <label className="cs-field">
          <span>Código do imóvel</span>
          <input name="referencia" maxLength={80} placeholder="Ex.: 1234" />
        </label>
      </div>
      <div className="hs-actions">
        <SiteLink to={sitePath("/buscar", brand)} className="ms-more-filters">
          <SlidersHorizontal size={18} /> Mais filtros
        </SiteLink>
        <div className="hs-action-items">
          <button type="submit" className="cs-button">
            <Search size={18} />
            Buscar imóvel
          </button>
        </div>
      </div>
    </form>
  );
}
