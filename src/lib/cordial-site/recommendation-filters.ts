import type { SiteFacets, SiteSearch } from "./contract";

// Emit only the confirmed, structured search. Do not forward arbitrary URL values,
// reference searches, or the user's free text to storage, analytics or the ranker.
export function recommendationFilters(search: SiteSearch, facets: SiteFacets) {
  const {
    q,
    referencia,
    exata: _exact,
    pagina: _page,
    visualizacao: _view,
    ordem: _order,
    ...filters
  } = search;
  if (
    q ||
    referencia ||
    (filters.tipo && !facets.types.some((t) => t.value === filters.tipo)) ||
    (filters.cidade && !facets.cities.some((t) => t.value === filters.cidade)) ||
    (filters.bairro &&
      !facets.districts.some(
        (t) => t.value === filters.bairro && (!filters.cidade || filters.cidade === t.city),
      )) ||
    (filters.estagio && !facets.stages.includes(filters.estagio))
  )
    return null;
  return filters;
}
