import type { SiteBrand } from "./brand";
import { readFavorites, toggleFavorite } from "./favorites";
import { measureAudienceAction } from "../site-audience/client";
import { trackSiteEvent } from "./experience";
import { visitorSelection } from "../selecoes/visitor-store";
import { VISITOR_SELECTION_LIMIT } from "../selecoes/visitor-rules";

export function connectSaved(
  shell: HTMLElement,
  brand: SiteBrand,
  signal: AbortSignal,
  mount: (kind: "favorites" | "selection") => void,
) {
  const favorites = shell.querySelectorAll<HTMLButtonElement>("[data-favorite-id]");
  const selection = shell.querySelectorAll<HTMLButtonElement>("[data-selection-id]");
  const counter = shell.querySelector(".cs-header-selection");
  const favoriteList = shell.querySelector<HTMLElement>("[data-no-favorites]");
  const loading = shell.querySelector<HTMLElement>("[data-loading-favorites]");
  const badge = (button: Element | null, text: string) => {
    if (!button) return;
    let tag = button.querySelector("span");
    if (!text) return tag?.remove();
    if (!tag) {
      tag = document.createElement("span");
      if (button.matches("[data-favorite-id]")) tag.className = "cs-saved";
      tag.setAttribute("aria-hidden", "true");
      button.append(tag);
    }
    tag.textContent = text;
  };
  const update = (reset = false) => {
    const ids = reset ? [] : readFavorites(brand);
    if (favoriteList && loading) {
      loading.hidden = !reset && !ids.length;
      favoriteList.hidden = !loading.hidden;
      if (ids.length) mount("favorites");
    }
    for (const el of favorites) {
      const active = ids.includes(el.dataset.favoriteId!);
      el.classList.toggle("is-active", active);
      el.setAttribute("aria-pressed", String(active));
      el.setAttribute("aria-label", active ? "Remover dos favoritos" : "Salvar nos favoritos");
      el.querySelector("svg")?.setAttribute("fill", active ? "currentColor" : "none");
      badge(el, active ? "Salvo" : "");
    }
    if (brand !== "cordial") return;
    const selected = reset ? [] : visitorSelection.get();
    counter?.setAttribute("aria-label", "Minha seleção, " + selected.length + " imóveis");
    badge(counter, selected.length ? String(selected.length) : "");
    if (selected.length && shell.querySelector(".cs-selection-toolbar")) mount("selection");
    for (const el of selection) {
      const active = selected.includes(el.dataset.selectionId!);
      el.setAttribute("aria-pressed", String(active));
      el.setAttribute(
        "aria-label",
        active ? "Remover da minha seleção" : "Adicionar à minha seleção",
      );
      if (el.lastChild?.nodeType === Node.TEXT_NODE)
        el.lastChild.textContent = active ? "Selecionado" : "Selecionar";
    }
  };
  function toggle(button: HTMLElement) {
    const id = button.dataset.favoriteId || button.dataset.selectionId;
    if (!id) return false;
    let message: string;
    if (button.dataset.favoriteId) {
      try {
        const saved = toggleFavorite(brand, id);
        message = saved
          ? "Salvo nos favoritos. Toque novamente para desfazer."
          : "Removido dos favoritos.";
        measureAudienceAction(brand, { kind: "favorite_change", propertyId: id });
        if (brand === "cordial")
          trackSiteEvent("favorite_changed", { propertyId: id, active: saved });
      } catch {
        message = "Seu navegador não permitiu salvar o favorito.";
      }
    } else if (brand === "cordial" && visitorSelection.toggle(id)) {
      const current = visitorSelection.get();
      const active = current.includes(id);
      message = active ? "Imóvel adicionado à seleção." : "Imóvel removido da seleção.";
      measureAudienceAction(brand, { kind: "selection_change", propertyId: id });
      trackSiteEvent("selection_changed", {
        propertyId: id,
        active,
        count: current.length,
        source: "card",
      });
    } else message = "A seleção aceita até " + VISITOR_SELECTION_LIMIT + " imóveis.";
    update();
    if (button.nextElementSibling) button.nextElementSibling.textContent = message;
    return true;
  }
  update();
  window.addEventListener("storage", () => update(), { signal });
  window.addEventListener("pageshow", () => update(), { signal });
  if (brand === "cordial")
    signal.addEventListener(
      "abort",
      visitorSelection.subscribe(() => update()),
    );
  signal.addEventListener("abort", () => {
    update(true);
    for (const el of [...selection, ...favorites])
      if (el.nextElementSibling) el.nextElementSibling.textContent = "";
  });
  return toggle;
}
