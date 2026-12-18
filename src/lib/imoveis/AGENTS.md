# src/lib/imoveis

- src/lib/imoveis/drive has its own AGENTS.md; read it before changing files there.
- Property catalog situation (disponível/desativado/arquivado) mirrors `shared_selection_property_eligible` and is exposed as `properties_catalog.situacao_rank` (pure twin in src/lib/imoveis/situacao.ts); only the catalog sends `situacao`, other `listImoveis` callers pass `situacao: "disponiveis"` — why: inactive listings stay visible but never leak into selection, agenda, ads or featured pickers.
- Property gallery (ficha + Fotos step) uses `resolveGalleryMode` in gallery-fallback.ts: `queue` only when loaded keys (`uploadKey ?? id`) cover every active photo, otherwise `safe` = database `position` order with reorder/cover disabled; photos without a stored thumbnail use the full signed URL — why: no active photo may disappear and an incomplete list must never be saved as the new order.

- `properties.mobiliado` (texto) só é lido/gravado por `src/lib/imoveis/mobiliado.ts` ('true'/'semi'/'false'/null), nunca por truthiness; os sites e filtros só tratam sim/não, então `semi` aparece apenas no texto do anúncio e na ficha — why: o texto 'false' é truthy e mostrava «Mobiliado: Sim», e semi mobiliado não pode virar "Mobiliado" no site.

- Photo/video storage paths are judged only by `isUnsafeStoragePath` (media-path-rule.ts), mirrored in the site views and functions: absolute URL or `..` as a path segment; upload names come from `safeUploadFileName` — why: a file named `full...jpg` hid a whole gallery on both sites.

- Property areas are stored in m² only; `area_*_unidade` (`m2`/`ha`, empty = m²) is display-only and every conversion/format goes through `area-unit.ts` (the form converts in `AreaInput`, the sites read `site_area_value`/`site_area_unit` and never multiply) — why: a second conversion turned hectares into 10,000× areas and "m²" was hard-coded in each screen.

- Registration ad text (registration-ad.ts): the AI writes only the opening (headline + paragraph), checked by `validateAdOpening` with `fallbackOpening` as the deterministic substitute; block order, emojis and lists come from `adSections`/`adBody`; `canonicalAd` appends only the missing footer parts (neutral invite, price, notice) and `property_ad_description` swaps the neutral invite per brand; a stored description that differs from the last approval is replaced only with `replaceExisting` — why: AI-ordered lists and an always-appended footer produced repetitive, duplicated and overwritten descriptions.
