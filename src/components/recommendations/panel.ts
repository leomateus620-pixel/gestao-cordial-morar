import { getSiteBrand } from "@/lib/cordial-site/brand";
import type { RecommendationProps } from "@/lib/cordial-site/recommendation-client";
import type { RecommendationProfile } from "@/lib/cordial-site/recommendations";
import type { PublicProperty } from "@/lib/cordial-site/contract";
import {
  areaLabel,
  areaLabels,
  displayArea,
  mediaPath,
  priceLabel,
  propertyPath,
} from "@/lib/cordial-site/card-format";
import { cardSrcSet } from "@/lib/cordial-site/card-photo-preload";
import { propertyUrl, propertyWhatsapp } from "@/lib/cordial-site/experience";
import { externalSitePath } from "@/lib/cordial-site/routing";
import { SITE_PUBLIC_HOSTS } from "@/lib/cordial-site/domains";
import "./panel.css";

function element<T extends keyof HTMLElementTagNameMap>(tag: T, className: string, text?: string) {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  return el;
}

function button(text: string, label: string, onClick: () => void) {
  const el = element("button", "rec-button", text);
  el.type = "button";
  el.setAttribute("aria-label", label);
  el.onclick = onClick;
  return el;
}

export function contact(p: PublicProperty, props: RecommendationProps) {
  const origin = `https://${SITE_PUBLIC_HOSTS[props.brand]}`;
  return propertyWhatsapp(p, props.whatsapp, propertyUrl(p, origin, props.brand));
}

function attributes(p: PublicProperty, { filters }: RecommendationProfile) {
  const count = (n: number | null, name: string) => (n ? `${n} ${name}${n === 1 ? "" : "s"}` : "");
  const basis = filters.areaTipo;
  const area = displayArea(p);
  const measurement =
    basis && (filters.areaMin != null || filters.areaMax != null) && p.areas[basis]
      ? `${areaLabels[basis]} ${areaLabel(p.areas[basis]!, p.areaUnits?.[basis])}`
      : area && `${area.label} ${area.text}`;
  return [
    count(p.bedrooms, "quarto"),
    measurement,
    count(p.parking, "vaga"),
    count(p.bathrooms, "banheiro"),
    p.financing && "Aceita financiamento",
    p.furnished && "Mobiliado",
    p.stage,
  ]
    .filter(Boolean)
    .slice(0, 2)
    .join(" · ")
    .replace(" m²", "\u00a0m²");
}

type Actions = {
  refresh?: () => void;
  dismiss: () => void;
  action: (event: "whatsapp" | "detail", id: string) => void;
  clear: () => Promise<void>;
  authorize: (allow: boolean) => Promise<boolean>;
};

function card(
  p: PublicProperty,
  profile: RecommendationProfile,
  props: RecommendationProps,
  actions: Actions,
  reason?: string,
) {
  const article = element("article", "rec-card");
  article.dataset.recommendationsCard = p.id;
  const photo = element("div", "rec-photo");
  const media = p.cover!;
  const image = element("img", "");
  image.width = 112;
  image.height = 112;
  image.alt = `${p.type} · Ref. ${p.reference}`;
  image.loading = "lazy";
  image.decoding = "async";
  image.fetchPriority = "low";
  image.sizes = "112px";
  image.srcset = cardSrcSet(media, props.brand);
  image.src = mediaPath(media, "thumb", props.brand);
  image.onerror = () => {
    photo.textContent = "Foto indisponível";
  };
  photo.append(image);
  const text = element("div", "rec-copy");
  const purpose = p.operation === "venda" ? "Venda" : "Aluguel";
  const reference = element("span", "rec-reference", `${purpose} · Ref. ${p.reference}`);
  const price = element("strong", "rec-price", priceLabel(p));
  const title = element(
    "h3",
    "rec-type",
    [p.type, p.district || p.city].filter(Boolean).join(" · "),
  );
  text.append(
    reference,
    ...(props.brand === "cordial" ? [price, title] : [title, price]),
    element("p", "rec-attributes", attributes(p, profile)),
  );
  const links = element("div", "rec-links");
  const view = element("a", "rec-view", "Ver imóvel");
  view.dataset.publicProperty = p.id;
  view.href = externalSitePath(propertyPath(p, props.brand), props.brand);
  const whatsapp = element("a", "rec-whatsapp", "WhatsApp");
  whatsapp.dataset.recommendationsWhatsapp = "";
  whatsapp.href = contact(p, props)!;
  whatsapp.target = "_blank";
  whatsapp.rel = "noopener noreferrer";
  view.setAttribute("aria-label", `Ver imóvel ${p.reference}`);
  whatsapp.setAttribute("aria-label", `WhatsApp sobre o imóvel ${p.reference}`);
  for (const link of [view, whatsapp]) {
    const measure = (event: MouseEvent) => {
      if (!event.defaultPrevented && (event.button === 0 || event.button === 1))
        actions.action(link === view ? "detail" : "whatsapp", p.id);
    };
    link.addEventListener("click", measure);
    link.addEventListener("auxclick", measure);
  }
  links.append(view, whatsapp);
  article.append(photo, text);
  if (reason) article.append(element("p", "rec-reason", reason));
  article.append(links);
  return article;
}

export function createPanel(
  props: RecommendationProps,
  signal: AbortSignal,
  mode: "manual" | "auto",
  actions: Actions,
) {
  const panel = element("section", "rec-panel");
  panel.id = "site-recommendations";
  panel.dataset.recommendationsPanel = "";
  panel.dataset.mode = mode;
  panel.setAttribute("aria-labelledby", "rec-heading");
  signal.addEventListener("abort", () => panel.remove(), { once: true });
  const heading = element("h2", "rec-heading", "Recomendações pra ti");
  heading.id = "rec-heading";
  const close = button("×", "Fechar recomendações", actions.dismiss);
  close.dataset.recommendationsClose = "";
  const header = element("header", "rec-head");
  header.append(heading, close);
  const body = element("div", "rec-body");
  const content = element("div", "rec-content");
  const message = element("p", "rec-message", "Conferindo os imóveis disponíveis…");
  message.setAttribute("role", "status");
  content.append(message);
  const preferences = element("div", "rec-settings");
  preferences.id = "rec-preferences";
  const optIn = element("input", "");
  optIn.type = "checkbox";
  optIn.dataset.recommendationsOptin = "";
  optIn.checked = props.authorized;
  const label = element("label", "rec-label");
  label.append(optIn, "Permitir abertura automática no máximo uma vez a cada 30 dias");
  const hint = element(
    "p",
    "rec-hint",
    "Com sua permissão, salvamos os critérios e códigos nesta marca por até 30 dias. No piloto, a IA pode ordenar opções próximas usando apenas atributos dos imóveis e sinais resumidos.",
  );
  hint.setAttribute("role", "status");
  if (!props.authorized && typeof navigator.locks?.request !== "function") {
    optIn.disabled = true;
    hint.textContent = "Este navegador permite apenas a abertura manual.";
  }
  optIn.onchange = async () => {
    optIn.disabled = true;
    const wanted = optIn.checked;
    try {
      const enabled = await actions.authorize(wanted);
      optIn.checked = enabled;
      hint.textContent =
        enabled !== wanted
          ? "Confira as permissões de privacidade do navegador."
          : enabled
            ? "Permissão salva neste navegador."
            : "Abertura automática desativada.";
    } catch {
      optIn.checked = !wanted;
      hint.textContent = "Não foi possível salvar a preferência neste navegador.";
    } finally {
      optIn.disabled = false;
    }
  };
  const clear = button("Limpar recomendações", "Limpar recomendações", () => {
    clear.disabled = true;
    void actions.clear().catch(() => {
      hint.textContent =
        "Não foi possível limpar os dados salvos. Verifique as permissões do navegador.";
      clear.disabled = false;
    });
  });
  clear.dataset.recommendationsClear = "";
  preferences.append(label, hint, clear);
  const footer = element("footer", "rec-foot");
  const nav = element("div", "rec-nav");
  const settings = button("Preferências", "Preferências de recomendações", () => {
    preferences.hidden = !preferences.hidden;
    settings.setAttribute("aria-expanded", String(!preferences.hidden));
    if (!preferences.hidden) body.scrollTop = body.scrollHeight;
  });
  settings.setAttribute("aria-controls", preferences.id);
  preferences.hidden = mode === "auto";
  settings.setAttribute("aria-expanded", String(!preferences.hidden));
  settings.classList.add("rec-preference-button");
  footer.append(settings, nav);
  if (actions.refresh) {
    const refresh = button(
      "Ver sugestões desta busca",
      "Ver sugestões desta busca",
      actions.refresh,
    );
    refresh.dataset.recommendationsRefresh = "";
    body.append(refresh);
  }
  body.append(content, preferences);
  panel.append(header, body, footer);
  document.addEventListener(
    "keydown",
    (event) => {
      if (
        event.key === "Escape" &&
        panel.isConnected &&
        !event.defaultPrevented &&
        !document.querySelector("dialog[open],[aria-modal=true],details[open]")
      )
        actions.dismiss();
    },
    { signal },
  );
  return {
    panel,
    empty(existing: boolean, error = false) {
      message.textContent = error
        ? "Não foi possível conferir os imóveis agora. Tente novamente em instantes."
        : existing
          ? "Nenhum imóvel desta lista está disponível dentro dos seus critérios agora."
          : "Ainda não encontramos opções compatíveis. Experimente filtrar por tipo e valor na busca.";
      const search = element("a", "rec-button", "Ir para a busca");
      search.href = externalSitePath(getSiteBrand(props.brand).basePath + "/buscar", props.brand);
      message.append(" ", search);
    },
    cards(
      items: PublicProperty[],
      profile: RecommendationProfile,
      reasons?: Record<string, string>,
    ) {
      const wide = window.matchMedia("(min-width: 1000px)");
      let index = 0;
      const count = element("span", "rec-index");
      count.setAttribute("aria-live", "polite");
      function display() {
        const desktop = wide.matches;
        const visible = desktop ? items : [items[index]];
        panel.dataset.count = String(visible.length);
        nav.hidden = desktop || items.length === 1;
        count.textContent = `${index + 1} de ${items.length}`;
        content.replaceChildren(
          ...visible.map((p) => card(p, profile, props, actions, reasons?.[p.id])),
        );
        body.scrollTop = 0;
      }
      if (items.length > 1) {
        const move = (by: number) => {
          index = (index + by + items.length) % items.length;
          display();
        };
        const previous = button("‹", "Imóvel anterior", () => move(-1));
        const next = button("›", "Próximo imóvel", () => move(1));
        next.dataset.recommendationsNext = "";
        nav.append(previous, count, next);
        wide.addEventListener("change", display, { signal });
      }
      display();
    },
  };
}
