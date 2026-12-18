import { useEffect, useState, type ReactNode } from "react";
import { Link, Outlet, useRouter, useRouterState, useHydrated } from "@tanstack/react-router";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowUpRight,
  Heart,
  Menu,
  Phone,
  X,
  ChevronDown,
  ListChecks,
  Home,
  KeyRound,
  MapPin,
  HousePlus,
  Building2,
  MessageCircle,
} from "lucide-react";
import type { SiteBootstrap } from "@/lib/cordial-site/contract";
import { searchSchema } from "@/lib/cordial-site/contract";
import { sitePath } from "@/lib/cordial-site/presentation";

import { getSiteBrand, type SiteBrand } from "@/lib/cordial-site/brand";
import { WhatsAppIcon, InstagramIcon, FacebookIcon } from "./SocialIcons";
import { SiteContext, SiteBrandContext, useSiteBrand } from "@/lib/cordial-site/context";
import { useVisitorSelection } from "@/lib/selecoes/visitor-store";
import {
  searchNavigationContext,
  rememberSearchCardOrigin,
  trackSiteEvent,
  whatsappNumber,
} from "@/lib/cordial-site/experience";
import { CardLinkContext } from "@/lib/cordial-site/card-link-context";
import { SitePerformance } from "./SitePerformance";
import { WhatsAppFloat } from "./WhatsAppFloat";
import { PublicPropertyBotLauncher } from "@/components/public-property-bot/Launcher";
import { SiteAnalytics } from "./SiteAnalytics";
import { SiteAudience } from "./SiteAudience";
import { loadBootstrap } from "@/lib/cordial-site/data";
import type { AudienceConfig, AudienceAction } from "@/lib/site-audience/contract";
import { audienceContactLink, measureAudienceAction } from "@/lib/site-audience/client";
import type { AudiencePlacement } from "@/lib/site-audience/contract";
import { siteAudienceMenu } from "@/lib/site-audience/navigation";
import cordialLogo from "@/assets/logo-cordial-imoveis.png.asset.json";
import morarLogo from "@/assets/logo-morar-imoveis.png.asset.json";
const destinationsFor = (name: string) => [
  [`Sobre a ${name}`, "/sobre"],
  ["Bairros", "/bairros"],
  ["Financiamento", "/financiamento"],
  ["Correspondente bancário", "/correspondente"],
  ["Notícias", "/noticias"],
  ["Pesquisa completa", "/buscar"],
];
export function SiteLink({
  to,
  children,
  originScrollTop,
  audienceMenu,
  audienceProperty,
  ...rest
}: Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: string;
  originScrollTop?: number;
  audienceMenu?: boolean;
  audienceProperty?: { id: string; placement: AudiencePlacement };
}) {
  const brand = useSiteBrand();
  const config = getSiteBrand(brand);
  const source = useRouterState({
    select: (s) => s.location.pathname + s.location.searchStr,
  });
  const scoped =
    brand === "morar" && (to === "/site" || to.startsWith("/site/") || to.startsWith("/site?"))
      ? config.basePath + to.slice(5)
      : to;
  const { pathname: path, search: query, hash } = new URL(scoped, "https://cordial.invalid");
  const raw = Object.fromEntries(new URLSearchParams(query));
  const parsed = path.endsWith("/buscar") ? searchSchema.safeParse(raw) : null;
  const search = parsed?.success
    ? Object.fromEntries(
        Object.keys(raw).map((key) => [key, parsed.data[key as keyof typeof parsed.data]]),
      )
    : raw;
  const searchOrigin = searchNavigationContext(path, source, brand);
  const menu = audienceMenu ? siteAudienceMenu(path, new URLSearchParams(query), brand) : null;
  const linkAction: AudienceAction | null = audienceProperty
    ? {
        kind: "property_click",
        propertyId: audienceProperty.id,
        placement: audienceProperty.placement,
      }
    : menu
      ? { kind: "menu_click", menu, placement: "header" }
      : null;
  const measureLink = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (linkAction && !event.defaultPrevented && (event.button === 0 || event.button === 1))
      measureAudienceAction(brand, linkAction);
  };
  return (
    <Link
      to={path}
      search={search}
      hash={hash.slice(1)}
      state={(current) => ({ ...current, publicSiteSearch: searchOrigin })}
      {...rest}
      data-site-audience-link={linkAction ? JSON.stringify(linkAction) : undefined}
      data-public-property={searchOrigin?.propertyId}
      onClick={(event) => {
        rest.onClick?.(event);
        measureLink(event);
        if (
          searchOrigin &&
          !event.defaultPrevented &&
          event.button === 0 &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.shiftKey &&
          !event.altKey &&
          (!event.currentTarget.target || event.currentTarget.target === "_self")
        )
          rememberSearchCardOrigin(searchOrigin, originScrollTop);
      }}
      onAuxClick={(event) => {
        rest.onAuxClick?.(event);
        if (event.button === 1) measureLink(event);
      }}
    >
      {children}
    </Link>
  );
}
export function SiteShell({
  data,
  brand = "cordial",
  preview = false,
  children,
}: {
  data: SiteBootstrap & { audience?: AudienceConfig | null };
  brand?: SiteBrand;
  preview?: boolean;
  children?: ReactNode;
}) {
  const hydrated = useHydrated();
  useEffect(() => {
    // The document's early controls relinquish ownership after hydration.
    if (hydrated) window.dispatchEvent(new Event("site:interactive"));
  }, [hydrated]);
  const config = getSiteBrand(brand);
  const destinations = destinationsFor(config.shortName);
  const pathFor = (path = "") => sitePath(path, brand);
  const [open, setOpen] = useState(false);
  const [currentData, setCurrentData] = useState(data);
  useEffect(() => setCurrentData(data), [data]);
  const { ids: selectedIds } = useVisitorSelection();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const router = useRouter();
  const navigating = useRouterState({ select: (s) => s.status !== "idle" });
  useEffect(() => {
    if (!hydrated || preview) return;
    const shell = document.querySelector<HTMLElement>("[data-site-shell]");
    if (!shell) return;
    const abort = new AbortController();
    void import("@/lib/cordial-site/recommendation-client")
      .then(({ connectRecommendations }) => connectRecommendations(shell, abort.signal))
      .catch(() => {});
    return () => abort.abort();
  }, [brand, hydrated, preview]);
  useEffect(() => {
    if (preview || brand !== "cordial") return;
    const viewport = window.visualViewport;
    const update = () =>
      document.documentElement.style.setProperty(
        "--cs-visible-height",
        `${viewport?.height ?? window.innerHeight}px`,
      );
    update();
    viewport?.addEventListener("resize", update);
    window.addEventListener("resize", update);
    return () => {
      viewport?.removeEventListener("resize", update);
      window.removeEventListener("resize", update);
      document.documentElement.style.removeProperty("--cs-visible-height");
    };
  }, [brand, preview]);
  useEffect(() => {
    setOpen(false);
  }, [path]);
  useEffect(() => {
    if (preview) return;
    // Refresh visible offers after withdrawal. The server and image endpoints always recheck eligibility.
    // Contact/CMS pages have no live offers; refreshing their parent can interrupt form input.
    const relative = path.slice(config.basePath.length);
    if (
      !["", "/", "/buscar", "/favoritos", "/bairros"].includes(relative) &&
      !relative.startsWith("/imovel/") &&
      !relative.startsWith("/selecao")
    )
      return;
    let bootstrapAbort: AbortController | null = null;
    const refresh = () => {
      const active = document.activeElement;
      const interacting =
        active instanceof HTMLElement &&
        (active.matches("input,textarea,select,[contenteditable=true]") ||
          !!active.closest("form"));
      if (
        document.visibilityState !== "visible" ||
        interacting ||
        document.querySelector('[role="dialog"][data-state="open"]')
      )
        return;
      // Background refresh touches only this brand's offer route, preserving the
      // shell, its focus, and drafts. Every actual media/API read still authorizes.
      void router
        .invalidate({
          filter: (match) => match.routeId.startsWith(`${config.basePath}/`),
          sync: false,
        })
        .catch(() => {});
      bootstrapAbort?.abort();
      bootstrapAbort = new AbortController();
      const signal = bootstrapAbort.signal;
      void loadBootstrap(signal, brand)
        .then((next) => {
          if (
            !signal.aborted &&
            next.available &&
            !document.querySelector('[role="dialog"][data-state="open"]') &&
            !(
              document.activeElement instanceof HTMLElement &&
              document.activeElement.matches("input,textarea,select")
            )
          ) {
            setCurrentData(next);
            window.dispatchEvent(new Event(`${brand}:availability-refresh`));
          }
        })
        .catch(() => {});
    };
    const timer = window.setInterval(refresh, 45_000);
    window.addEventListener("focus", refresh);
    window.addEventListener("site:refresh", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("site:refresh", refresh);
      bootstrapAbort?.abort();
    };
  }, [router, path, config.basePath, brand, preview]);
  useEffect(() => {
    const connection = (
      navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
    ).connection;
    const root = document.querySelector<HTMLElement>("[data-site-shell]");
    if (root && (connection?.saveData || /^(slow-2g|2g|3g)$/.test(connection?.effectiveType ?? "")))
      root.dataset.light = "true";
  }, []);
  const { settings } = currentData;
  const observed =
    typeof document !== "undefined" &&
    document.querySelector('[data-site-shell][data-observed="true"]');
  const floatContact =
    !["", "/", "/buscar", "/contato", "/anuncie", "/favoritos", "/selecao"].includes(
      path.slice(config.basePath.length),
    ) && !path.includes("/imovel/");
  return (
    <SiteBrandContext.Provider value={brand}>
      <SiteContext.Provider value={currentData}>
        <div
          className={config.themeClass}
          data-site-shell={brand}
          data-card-settings={JSON.stringify({
            canonicalOrigin: data.canonicalOrigin,
            settings: { whatsapp: data.settings.whatsapp },
          })}
          data-measurement={
            !preview
              ? JSON.stringify({
                  analyticsMeasurementId: settings.analyticsMeasurementId,
                  analyticsManualEventsOnly: settings.analyticsManualEventsOnly,
                  gtmContainerId: settings.gtmContainerId,
                  privacy: settings.privacy?.trim() ? "available" : "",
                })
              : undefined
          }
        >
          {!preview && (
            <SiteAudience
              key={brand}
              brand={brand}
              initialConfig={data.audience}
              hasPrivacy={Boolean(settings.privacy?.trim())}
            />
          )}
          {!preview && !currentData.recommendationsDisabled && (
            <div
              data-recommendations-root=""
              data-recommendations=""
              data-auto-enabled={currentData.recommendationsAuto === true ? "true" : "false"}
              data-navigating={navigating ? "true" : "false"}
              data-whatsapp={settings.whatsapp}
              data-origin={currentData.canonicalOrigin ?? ""}
              suppressHydrationWarning
            />
          )}
          {!preview && !observed && brand === "cordial" && <SitePerformance />}
          <a className="cs-skip" href="#conteudo">
            Ir para o conteúdo
          </a>
          {!data.indexable && (
            <div className="cs-preview">{config.name} · Ambiente de homologação</div>
          )}
          <header className="cs-header">
            <div className="cs-container cs-header-inner">
              <SiteLink
                to={pathFor("/")}
                className="cs-brand"
                aria-label={`${config.name}, início`}
              >
                <img
                  src={brand === "cordial" ? cordialLogo.url : morarLogo.url}
                  fetchPriority="low"
                  decoding="async"
                  width={brand === "cordial" ? 936 : 641}
                  height={brand === "cordial" ? 160 : 200}
                  alt={config.name}
                />
              </SiteLink>
              <nav className="cs-desktop-nav" aria-label="Navegação principal">
                <SiteLink to={pathFor("/buscar?finalidade=venda")} audienceMenu>
                  {brand === "cordial" && <Home size={16} strokeWidth={1.8} aria-hidden />}Comprar
                </SiteLink>
                <SiteLink to={pathFor("/buscar?finalidade=aluguel")} audienceMenu>
                  {brand === "cordial" && <KeyRound size={16} strokeWidth={1.8} aria-hidden />}
                  Alugar
                </SiteLink>
                <SiteLink to={pathFor("/bairros")} audienceMenu>
                  <MapPin size={16} strokeWidth={1.8} aria-hidden />
                  Bairros
                </SiteLink>
                <SiteLink to={pathFor("/anuncie")} audienceMenu>
                  {brand === "cordial" && <HousePlus size={16} strokeWidth={1.8} aria-hidden />}
                  Anuncie seu imóvel
                </SiteLink>
                <details
                  className="cs-menu"
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.currentTarget.open = false;
                      e.currentTarget.querySelector("summary")?.focus();
                    }
                  }}
                >
                  <summary>
                    {brand === "cordial" && <Building2 size={16} strokeWidth={1.8} aria-hidden />}A{" "}
                    {config.shortName} <ChevronDown size={14} />
                  </summary>
                  <div>
                    {destinations
                      .filter(([, to]) => to !== "/bairros")
                      .map(([label, to]) => (
                        <SiteLink
                          key={to}
                          to={pathFor(to)}
                          audienceMenu
                          onClick={(e) => {
                            const details = e.currentTarget.closest("details");
                            if (details) details.open = false;
                          }}
                        >
                          {label}
                        </SiteLink>
                      ))}
                    {settings.instagram && (
                      <a
                        className="cs-social-backup"
                        href={settings.instagram}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Instagram <ArrowUpRight size={16} />
                      </a>
                    )}
                    {settings.facebook && (
                      <a
                        className="cs-social-backup"
                        href={settings.facebook}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Facebook <ArrowUpRight size={16} />
                      </a>
                    )}
                  </div>
                </details>
                <SiteLink to={pathFor("/contato")} audienceMenu>
                  {brand === "cordial" && <MessageCircle size={16} strokeWidth={1.8} aria-hidden />}
                  Contato
                </SiteLink>
              </nav>
              <div className="cs-header-actions">
                <PublicPropertyBotLauncher brand={brand} whatsapp={settings.whatsapp} />
                {brand === "cordial" && (
                  <SiteLink
                    to={pathFor("/selecao")}
                    audienceMenu
                    className="cs-icon-button cs-header-selection"
                    aria-label={`Minha seleção, ${selectedIds.length} imóveis`}
                  >
                    <ListChecks size={20} />
                    {selectedIds.length > 0 && <span>{selectedIds.length}</span>}
                  </SiteLink>
                )}
                {(
                  [
                    ["instagram", "Instagram", InstagramIcon],
                    ["facebook", "Facebook", FacebookIcon],
                  ] as const
                ).map(([k, label, Icon]) =>
                  settings[k] ? (
                    <a
                      key={k}
                      href={settings[k]}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cs-icon-button cs-header-social"
                      aria-label={`${label} da ${config.name} (abre em nova aba)`}
                      title={label}
                    >
                      <Icon width={20} height={20} />
                    </a>
                  ) : null,
                )}
                <SiteLink
                  to={pathFor("/favoritos")}
                  audienceMenu
                  className="cs-icon-button"
                  aria-label="Meus favoritos"
                >
                  <Heart size={20} />
                </SiteLink>
                <Dialog.Root open={open} onOpenChange={setOpen}>
                  <Dialog.Trigger
                    className="cs-icon-button cs-mobile-toggle"
                    aria-label="Abrir menu"
                  >
                    <Menu />
                  </Dialog.Trigger>
                  <Dialog.Portal>
                    <Dialog.Overlay className={`${config.themeClass} cs-dialog-overlay`} />
                    <Dialog.Content
                      className={`${config.themeClass} cs-drawer cs-navigation-drawer`}
                    >
                      <Dialog.Title>Encontre seu lugar</Dialog.Title>
                      <Dialog.Description>
                        Navegue pelo site da {config.shortName}.
                      </Dialog.Description>
                      <Dialog.Close
                        className="cs-icon-button cs-dialog-close"
                        aria-label="Fechar menu"
                      >
                        <X />
                      </Dialog.Close>
                      <nav aria-label="Menu móvel">
                        {[
                          ["Comprar", "/buscar?finalidade=venda"],
                          ["Alugar", "/buscar?finalidade=aluguel"],
                          ["Anuncie seu imóvel", "/anuncie"],
                          ...destinations,
                          ["Contato", "/contato"],
                          ["Favoritos", "/favoritos"],
                          ...(brand === "cordial" ? [["Minha seleção", "/selecao"]] : []),
                        ].map(([label, to]) => (
                          <SiteLink
                            key={to}
                            to={pathFor(to)}
                            audienceMenu
                            onClick={() => setOpen(false)}
                          >
                            {label}
                            <ArrowUpRight size={18} />
                          </SiteLink>
                        ))}
                        {whatsappNumber(settings.whatsapp) && (
                          <a
                            className="ms-nav-whatsapp"
                            href={`https://wa.me/${whatsappNumber(settings.whatsapp)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            {...audienceContactLink(brand, "whatsapp_click", "header")}
                          >
                            <WhatsAppIcon width={22} height={22} />
                            Conversar pelo WhatsApp
                            <ArrowUpRight size={18} />
                          </a>
                        )}
                        {(settings.instagram || settings.facebook) && (
                          <div className="cs-nav-social">
                            {settings.instagram && (
                              <a
                                className="cs-icon-button"
                                href={settings.instagram}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Instagram da ${config.name}`}
                              >
                                <InstagramIcon width={22} height={22} />
                              </a>
                            )}
                            {settings.facebook && (
                              <a
                                className="cs-icon-button"
                                href={settings.facebook}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Facebook da ${config.name}`}
                              >
                                <FacebookIcon width={22} height={22} />
                              </a>
                            )}
                          </div>
                        )}
                      </nav>
                    </Dialog.Content>
                  </Dialog.Portal>
                </Dialog.Root>
              </div>
            </div>
          </header>
          <main id="conteudo" tabIndex={-1}>
            <CardLinkContext.Provider value={SiteLink}>
              {children ?? <Outlet />}
            </CardLinkContext.Provider>
          </main>
          <footer className="cs-footer">
            <div className="cs-container">
              <div className="cs-footer-grid">
                <div>
                  <img
                    src={config.logo}
                    loading="lazy"
                    decoding="async"
                    fetchPriority="low"
                    width={config.logoWidth}
                    height={config.logoHeight}
                    alt={config.name}
                  />
                  <p>{settings.tagline}</p>
                  {settings.creci && <p>{settings.creci}</p>}
                </div>
                <div>
                  <h2>Seu próximo endereço</h2>
                  <SiteLink to={pathFor("/buscar?finalidade=venda")}>Imóveis para comprar</SiteLink>
                  <SiteLink to={pathFor("/buscar?finalidade=aluguel")}>
                    Imóveis para alugar
                  </SiteLink>
                  <SiteLink to={pathFor("/bairros")}>Encontre por bairro</SiteLink>
                  <SiteLink to={pathFor("/buscar")}>Pesquisa completa</SiteLink>
                  {brand === "cordial" && (
                    <SiteLink to={pathFor("/selecao")}>Minha seleção</SiteLink>
                  )}
                </div>
                <div>
                  <h2>Conte com a {config.shortName}</h2>
                  <SiteLink to={pathFor("/anuncie")}>Anuncie seu imóvel</SiteLink>
                  {destinations
                    .filter((x) => !["/bairros", "/buscar"].includes(x[1]))
                    .map(([label, to]) => (
                      <SiteLink to={pathFor(to)} key={to}>
                        {label}
                      </SiteLink>
                    ))}
                </div>
                <div>
                  <h2>Vamos conversar</h2>
                  {settings.phone && (
                    <a
                      {...audienceContactLink(brand, "phone_click", "footer")}
                      href={`tel:${settings.phone.replace(/[^+\d]/g, "")}`}
                    >
                      <Phone size={16} />
                      {settings.phone}
                    </a>
                  )}
                  {settings.email && (
                    <a
                      {...audienceContactLink(brand, "email_click", "footer")}
                      href={`mailto:${settings.email}`}
                    >
                      {settings.email}
                    </a>
                  )}
                  {whatsappNumber(settings.whatsapp) && (
                    <a
                      href={`https://wa.me/${whatsappNumber(settings.whatsapp)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      {...audienceContactLink(brand, "whatsapp_click", "footer")}
                    >
                      WhatsApp da equipe <ArrowUpRight size={16} />
                    </a>
                  )}
                  {settings.address && <p>{settings.address}</p>}
                  {settings.hours && <p>{settings.hours}</p>}
                  <SiteLink to={pathFor("/contato")}>
                    Entre em contato <ArrowUpRight size={16} />
                  </SiteLink>
                </div>
              </div>
              <div className="cs-footer-bottom">
                <span>
                  © {new Date().getFullYear()} {settings.brand}
                </span>
                <SiteLink to={pathFor("/privacidade")}>Privacidade</SiteLink>
                {!preview && !observed && <SiteAnalytics settings={settings} brand={brand} />}
                {(
                  [
                    ["instagram", "Instagram"],
                    ["facebook", "Facebook"],
                    ["youtube", "YouTube"],
                    ["tiktok", "TikTok"],
                    ["linkedin", "LinkedIn"],
                  ] as const
                ).map(([k, label]) =>
                  settings[k] ? (
                    <a key={k} href={settings[k]} target="_blank" rel="noopener noreferrer">
                      {k === "instagram" && <InstagramIcon width={18} height={18} />}
                      {k === "facebook" && <FacebookIcon width={18} height={18} />} {label}{" "}
                      <ArrowUpRight size={14} />
                    </a>
                  ) : null,
                )}
              </div>
            </div>
          </footer>
          {brand === "morar" && floatContact && whatsappNumber(settings.whatsapp) && (
            <WhatsAppFloat
              number={whatsappNumber(settings.whatsapp)!}
              brandName={config.name}
              shortName={config.shortName}
              isProperty={path.includes("/imovel/")}
            />
          )}
          {brand !== "morar" && whatsappNumber(settings.whatsapp) && floatContact && (
            <a
              className="cs-whatsapp"
              href={`https://wa.me/${whatsappNumber(settings.whatsapp)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Conversar com a ${config.shortName} no WhatsApp`}
              {...audienceContactLink(brand, "whatsapp_click", "floating", undefined, () => {
                if (brand === "cordial")
                  trackSiteEvent("whatsapp_click", { source: "institutional" });
              })}
            >
              <WhatsAppIcon width={23} height={23} />
              <span>Vamos conversar</span>
            </a>
          )}
        </div>
      </SiteContext.Provider>
    </SiteBrandContext.Provider>
  );
}
export function SiteError({ reset }: { reset?: () => void }) {
  const router = useRouter();
  return (
    <div className="cs-container cs-state" role="alert">
      <span className="cs-eyebrow">Vamos tentar novamente</span>
      <h1>Não foi possível carregar esta página.</h1>
      <p>
        O serviço está temporariamente indisponível. Seus filtros continuam no endereço da página.
      </p>
      <button
        className="cs-button"
        onClick={async () => {
          await router.invalidate();
          reset?.();
        }}
      >
        Tentar novamente
      </button>
    </div>
  );
}
export function SitePending() {
  return (
    <div className="cs-container cs-state" role="status">
      <div className="cs-loading-line" />
      <p>Preparando os imóveis para você…</p>
    </div>
  );
}
export function SiteNotFound() {
  const brand = useSiteBrand();
  const config = getSiteBrand(brand);
  return (
    <div className="cs-container cs-state">
      <p className="cs-eyebrow">Página não encontrada</p>
      <h1>Vamos encontrar um novo caminho.</h1>
      <p>Este endereço não existe no site da {config.shortName}.</p>
      <SiteLink className="cs-button" to={sitePath("/", brand)}>
        Voltar ao início
      </SiteLink>
    </div>
  );
}
