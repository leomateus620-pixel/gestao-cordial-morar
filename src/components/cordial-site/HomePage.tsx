import { HomeExtras } from "./HomeExtras";
import type React from "react";
import {
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bath,
  BedDouble,
  CarFront,
  MapPin,
  Ruler,
  Search,
  X,
} from "lucide-react";
import { Await } from "@tanstack/react-router";
import type { SiteBrand } from "@/lib/cordial-site/brand";
import type { PublicProperty } from "@/lib/cordial-site/contract";
import type { HomeData, HomeHeroData } from "@/lib/cordial-site/home-loader";
import type { CardGalleryHint } from "@/lib/cordial-site/card-gallery";
import { cardSrcSet, resetSpeculativeScope } from "@/lib/cordial-site/card-photo-preload";
import {
  displayArea,
  mediaPath,
  priceLabel,
  propertyPath,
  sitePath,
} from "@/lib/cordial-site/presentation";
import { SiteLink } from "./SiteShell";
import { useSite, useSiteBrand } from "@/lib/cordial-site/context";
import { FavoriteButton, PropertyImage } from "./PropertyCard";
import { HomeSearch } from "./HomeSearch";
import { useCardPhotos } from "./useCardPhotos";

import { CardPhotoControls } from "./CardPhotoControls";
import { FeaturedPhoto } from "./FeaturedPhoto";
import { RecentProperties } from "./RecentProperties";
import { propertyUrl, propertyWhatsapp } from "@/lib/cordial-site/experience";
import { WhatsAppIcon } from "./SocialIcons";
import { audienceContactLink } from "@/lib/site-audience/client";

const opLabel = (p: PublicProperty) => (p.operation === "venda" ? "Venda" : "Aluguel");
const place = (p: PublicProperty) => [p.district, p.city].filter(Boolean).join(" · ");
function Attributes({ p }: { p: PublicProperty }) {
  const area = displayArea(p);
  const items = [
    p.bedrooms ? { icon: BedDouble, text: `${p.bedrooms} dorm.` } : null,
    p.bathrooms ? { icon: Bath, text: `${p.bathrooms} banh.` } : null,
    p.parking ? { icon: CarFront, text: `${p.parking} vaga${p.parking > 1 ? "s" : ""}` } : null,
    area ? { icon: Ruler, text: area.text + " · " + area.label } : null,
  ].filter(Boolean) as Array<{ icon: typeof Bath; text: string }>;
  if (!items.length) return null;
  return (
    <ul className="cs-hx-attrs">
      {items.map((i) => (
        <li key={i.text}>
          <i.icon size={14} strokeWidth={1.7} aria-hidden />
          {i.text}
        </li>
      ))}
    </ul>
  );
}

type HomeCardVariant = "lg" | "sm" | "compact";

function homeCardSizes(_brand: SiteBrand, variant: HomeCardVariant, _count: number) {
  return variant === "compact"
    ? "(max-width: 640px) 100vw, (max-width: 960px) 47vw, min(31vw, 410px)"
    : "(max-width: 640px) 100vw, (max-width: 1100px) 47vw, min(24vw, 320px)";
}

/** Card compacto da home: foto + dados essenciais, uma ação principal e favorito. */
function HomeCard({
  p,
  variant,
  sizes,
  galleryHint,

  renderOffscreenImages,
}: {
  p: PublicProperty;
  variant: HomeCardVariant;
  sizes: string;
  galleryHint?: Promise<CardGalleryHint | null>;

  renderOffscreenImages: boolean;
}) {
  const brand = useSiteBrand();
  const title = `${p.type ?? "Imóvel"}${p.district ? ` no ${p.district}` : ""}`;
  const photoRoot = useRef<HTMLDivElement | null>(null);
  const photos = useCardPhotos(p, brand, photoRoot, sizes, galleryHint, true, false);
  const [nearViewport, setNearViewport] = useState(false);
  const showPhoto = nearViewport || renderOffscreenImages || !p.cover;
  useEffect(() => {
    const target = photoRoot.current;
    if (!target || showPhoto) return;
    if (typeof IntersectionObserver === "undefined") {
      setNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setNearViewport(true);
        observer.disconnect();
      },
      { rootMargin: "80px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [showPhoto]);
  return (
    <article className={`cs-hx-card cs-hx-card-${variant}`}>
      <div
        className="cs-hx-card-media"
        ref={photoRoot}
        {...photos.swipeHandlers}
        onPointerEnter={(e) => e.pointerType !== "touch" && photos.prepare(1)}
      >
        <SiteLink
          to={propertyPath(p, brand)}
          audienceProperty={{ id: p.id, placement: "home" }}
          className="cs-hx-card-media-link"
          aria-label={title}
          tabIndex={-1}
        >
          {showPhoto && variant !== "compact" ? (
            <FeaturedPhoto
              key={`${p.id}:${p.cover?.version}`}
              media={photos.media}
              sizes={photos.imageSizes}
              alt={title}
              fetchPriority={variant === "lg" ? "auto" : "low"}
            />
          ) : showPhoto ? (
            <PropertyImage
              media={photos.media}
              alt={title}
              sizes={photos.imageSizes}
              fetchPriority={variant === "lg" ? "auto" : "low"}
            />
          ) : (
            p.cover && (
              <noscript>
                <img
                  src={mediaPath(p.cover, "card", brand)}
                  srcSet={cardSrcSet(p.cover, brand)}
                  sizes={sizes}
                  width={p.cover.width ?? 960}
                  height={p.cover.height ?? 640}
                  alt={title}
                  loading="lazy"
                  decoding="async"
                />
              </noscript>
            )
          )}
          <span className="cs-hx-badge">{opLabel(p)}</span>
        </SiteLink>
        {photos.enabled && (
          <CardPhotoControls
            reference={p.reference}
            index={photos.index}
            count={photos.galleryState === "ready" ? photos.images.length : p.photoCount}
            switching={photos.switching}
            failed={photos.failed}
            onMove={(d) => void photos.move(d)}
            onPrepare={(direction) => photos.prepare(direction)}
          />
        )}
      </div>
      <div className="cs-hx-fav">
        <FavoriteButton id={p.id} />
      </div>
      <div className="cs-hx-card-body">
        <strong className="cs-hx-price">{priceLabel(p)}</strong>
        <h3>
          <SiteLink to={propertyPath(p, brand)} audienceProperty={{ id: p.id, placement: "home" }}>
            {p.type ?? "Imóvel"}
          </SiteLink>
        </h3>
        <p className="cs-hx-place">
          <MapPin size={13} aria-hidden /> {place(p) || "Localização sob consulta"}
        </p>
        <Attributes p={p} />
        <div className="cs-hx-meta">
          <small className="cs-hx-ref">Ref. {p.reference}</small>
          <HomeWhatsapp property={p} />
        </div>
      </div>
    </article>
  );
}

function HeroImage({ property, image, onSettled }: HomeHeroData & { onSettled?: () => void }) {
  const brand = useSiteBrand();
  const edited = useRef<HTMLImageElement>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const editUrl = image?.url;
  const focus = image ?? property.cover;
  const showEdit = Boolean(editUrl && failedUrl !== editUrl);
  useEffect(() => {
    const img = edited.current;
    if (!showEdit || !editUrl || !img?.complete) return;
    if (img.naturalWidth) onSettled?.();
    else setFailedUrl(editUrl);
  }, [editUrl, showEdit, onSettled]);
  return (
    <div
      className="cs-hx-hero-media"
      aria-hidden
      style={
        focus
          ? ({
              "--cs-hx-focal": `${Math.round((focus.focalX ?? 0.5) * 100)}% ${Math.round((focus.focalY ?? 0.5) * 100)}%`,
            } as React.CSSProperties)
          : undefined
      }
    >
      <div className="cs-hx-hero-layer">
        {showEdit ? (
          // Edited derivative failed → fall back once to the authorized original of the same property.
          <img
            ref={edited}
            src={editUrl ?? undefined}
            alt=""
            width={1536}
            height={1024}
            fetchPriority="high"
            decoding="async"
            className="cs-hx-showcase-img"
            onLoad={onSettled}
            onError={() => setFailedUrl(editUrl ?? null)}
          />
        ) : (
          <PropertyImage
            media={property.cover}
            alt=""
            priority
            size="full"
            sizes={brand === "morar" ? "100vw" : "(max-width: 860px) 100vw, min(50vw, 680px)"}
            onImageReady={onSettled}
            onImageError={onSettled}
          />
        )}
      </div>
    </div>
  );
}

function HomeWhatsapp({
  property,
  placement = "home",
}: {
  property: PublicProperty;
  placement?: "hero" | "home";
}) {
  const brand = useSiteBrand();
  const { canonicalOrigin, settings } = useSite();
  const url =
    canonicalOrigin &&
    propertyWhatsapp(property, settings.whatsapp, propertyUrl(property, canonicalOrigin, brand));
  return url ? (
    <a
      href={url}
      className="cs-context-wa"
      target="_blank"
      rel="noreferrer"
      aria-label={`Conversar no WhatsApp sobre o imóvel ${property.reference}`}
      {...audienceContactLink(brand, "whatsapp_click", placement, property.id)}
    >
      <WhatsAppIcon width={18} height={18} /> WhatsApp
    </a>
  ) : null;
}

function WeeklyCaption({ p }: { p: PublicProperty }) {
  const brand = useSiteBrand();
  return (
    <div className="cs-weekly">
      <SiteLink to={propertyPath(p, brand)} audienceProperty={{ id: p.id, placement: "hero" }}>
        <span className="cs-eyebrow">Imóvel da semana · Ref. {p.reference}</span>
        <strong>
          {p.type || "Imóvel"}
          {place(p) && " · " + place(p)}
        </strong>
        <span>
          {opLabel(p)} · {priceLabel(p)}
        </span>
        <ArrowUpRight size={23} aria-label="Ver detalhes" />
      </SiteLink>
      <HomeWhatsapp property={p} placement="hero" />
    </div>
  );
}

function DistrictsBody({ idPrefix }: { idPrefix: string }) {
  const brand = useSiteBrand();
  const { facets } = useSite();
  const cities = useMemo(
    () =>
      [...new Set(facets.districts.map((d) => d.city))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [facets.districts],
  );
  const [city, setCity] = useState("");
  const [q, setQ] = useState("");
  const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const list = facets.districts
    .filter((d) => (!city || d.city === city) && (!q || norm(d.value).includes(norm(q))))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, "pt-BR"))
    .slice(0, idPrefix === "drawer" ? 30 : 6);
  return (
    <>
      {cities.length > 1 && (
        <label className="cs-hx-field">
          <span>Cidade</span>
          <select value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">Todas</option>
            {cities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      )}
      <label className="cs-hx-field">
        <span>Buscar bairro</span>
        <span className="cs-hx-input">
          <Search size={15} aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Ex.: Centro"
            data-autofocus={idPrefix === "drawer" ? "" : undefined}
          />
        </span>
      </label>
      <ul>
        {list.map((d) => (
          <li key={`${d.city}:${d.value}`}>
            <SiteLink
              to={sitePath(
                `/buscar?${new URLSearchParams({ cidade: d.city, bairro: d.value })}`,
                brand,
              )}
            >
              <span>
                <b>{d.value}</b>
                {!city && cities.length > 1 && <small>{d.city}</small>}
              </span>
              <em
                aria-label={`${d.count} ${d.count === 1 ? "imóvel publicado" : "imóveis publicados"}`}
              >
                {d.count}
              </em>
            </SiteLink>
          </li>
        ))}
        {!list.length && <li className="cs-hx-note">Nenhum bairro encontrado.</li>}
      </ul>
      <SiteLink to={sitePath("/bairros", brand)} className="cs-text-link">
        Ver todos <ArrowUpRight size={16} />
      </SiteLink>
    </>
  );
}

function DistrictsPanel() {
  return (
    <aside className="cs-hx-districts" aria-labelledby="cs-hx-districts-title">
      <h2 id="cs-hx-districts-title">Bairros</h2>
      <DistrictsBody idPrefix="panel" />
    </aside>
  );
}

/** Compact access for phones/narrow tablets: native modal dialog (focus containment + Escape). */
function DistrictsDrawer() {
  const ref = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const show = () => {
    setOpen(true);
    requestAnimationFrame(() => {
      ref.current?.showModal();
      ref.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    });
  };
  const close = () => ref.current?.close();
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="cs-hx-districts-trigger"
        aria-haspopup="dialog"
        onClick={show}
      >
        <MapPin size={16} aria-hidden /> Buscar por bairro
      </button>
      <dialog
        ref={ref}
        className="cs-hx-drawer"
        aria-labelledby="cs-hx-drawer-title"
        onClose={() => {
          setOpen(false);
          trigger.current?.focus();
        }}
        onClick={(e) => {
          if (e.target === ref.current) close();
        }}
      >
        <div className="cs-hx-drawer-head">
          <h2 id="cs-hx-drawer-title">Buscar por bairro</h2>
          <button type="button" className="cs-icon-button" onClick={close} aria-label="Fechar">
            <X size={20} aria-hidden />
          </button>
        </div>
        {open && (
          <div className="cs-hx-districts cs-hx-drawer-body">
            <DistrictsBody idPrefix="drawer" />
          </div>
        )}
      </dialog>
    </>
  );
}

function EmptyHomeHero({ onSettled }: { onSettled?: () => void }) {
  useEffect(() => onSettled?.(), [onSettled]);
  return (
    <div className="cs-hx-hero-media cs-no-cover" aria-hidden>
      <MapPin size={42} />
      Santa Rosa e região
    </div>
  );
}

export function HomeHero({ hero, onSettled }: Pick<HomeData, "hero"> & { onSettled?: () => void }) {
  const brand = useSiteBrand();
  const { settings } = useSite();
  const morar = brand === "morar";
  const photo = (
    <Await promise={hero} fallback={<div className="cs-hx-hero-media" aria-hidden />}>
      {(data) =>
        data ? (
          <HeroImage {...data} onSettled={onSettled} />
        ) : (
          <EmptyHomeHero onSettled={onSettled} />
        )
      }
    </Await>
  );
  if (morar)
    return (
      <section className="ms-opening">
        <div className="ms-panorama">
          {photo}
          <div className="cs-container">
            <h1>
              O seu próximo lar.
              <br />
              Mais perto de você<span>.</span>
            </h1>
            {settings.visibility?.home.districts !== false && (
              <SiteLink to={sitePath("/bairros", brand)}>
                <MapPin size={19} />
                Encontrar por bairro <ArrowUpRight size={17} />
              </SiteLink>
            )}
          </div>
        </div>
        <div className="cs-container ms-search-strip">
          <HomeSearch />
        </div>
      </section>
    );
  return (
    <section className="cs-container cs-opening">
      <div className="cs-opening-intro">
        <p className="cs-eyebrow">Santa Rosa e região</p>
        <h1>
          Sentir-se <em>em casa.</em>
        </h1>
        <p>Esse é o nosso compromisso com você.</p>
        <HomeSearch />
        <div className="cs-decision-links">
          {settings.visibility?.home.districts !== false && (
            <SiteLink to={sitePath("/bairros")}>
              Explore por bairro <ArrowUpRight size={16} />
            </SiteLink>
          )}
          <SiteLink to={sitePath("/selecao")}>
            Minha seleção <ArrowUpRight size={16} />
          </SiteLink>
        </div>
      </div>
      <div className="cs-cover">
        {photo}
        <Suspense fallback={null}>
          <Await promise={hero}>
            {(data) =>
              data ? (
                <WeeklyCaption p={data.property} />
              ) : (
                <SiteLink className="cs-text-link" to={sitePath("/buscar")}>
                  Explorar o catálogo <ArrowRight size={18} />
                </SiteLink>
              )
            }
          </Await>
        </Suspense>
      </div>
    </section>
  );
}

function PurchaseGuide() {
  return (
    <section className="cs-guidance">
      <div className="cs-container">
        <div>
          <p className="cs-eyebrow">Financiamento</p>
          <h2>Compra bem orientada</h2>
        </div>
        <p>Entenda como a entrada, o prazo e as parcelas entram no planejamento da sua compra.</p>
        <div>
          <SiteLink to={sitePath("/financiamento")}>
            Entender o financiamento <ArrowUpRight size={18} />
          </SiteLink>
          <SiteLink to={sitePath("/correspondente")}>
            Correspondente bancário <ArrowUpRight size={18} />
          </SiteLink>
        </div>
      </div>
    </section>
  );
}

export function HomePage({ hero, listings, featuredGalleries, rentals }: HomeData) {
  const { settings } = useSite();
  const brand = useSiteBrand();
  const visibility = settings.visibility?.home;
  const showFeatured = visibility?.featured !== false;
  const showDistricts = visibility?.districts !== false;
  // Route invalidation can deliver newer promises before their data. Keep the current
  // section visible until the replacement is ready, including a confirmed empty result.
  const visibleHero = useDeferredValue(hero);
  const visibleListings = useDeferredValue(listings);
  const galleryHints = useMemo(() => {
    const hints = new Map<string, Promise<CardGalleryHint | null>>();
    return (id: string) => {
      if (!hints.has(id))
        hints.set(
          id,
          featuredGalleries.then((items) => items[id] ?? null),
        );
      return hints.get(id)!;
    };
  }, [featuredGalleries]);
  const [heroSettled, setHeroSettled] = useState(false);
  const [wideViewport, setWideViewport] = useState(false);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 761px)");
    const update = () => setWideViewport(desktop.matches);
    update();
    desktop.addEventListener("change", update);
    return () => desktop.removeEventListener("change", update);
  }, []);
  const releaseCardImages = useCallback(() => setHeroSettled(true), []);
  const renderOffscreenImages = wideViewport && heroSettled;
  useEffect(() => resetSpeculativeScope(`${brand}:home`), [brand]);
  return (
    <>
      <HomeHero hero={visibleHero} onSettled={releaseCardImages} />
      <HomeExtras />
      {brand === "cordial" ? (
        <PurchaseGuide />
      ) : (
        <>
          {rentals && visibility?.more !== false && (
            <Await
              promise={rentals}
              fallback={
                <div className="cs-container cs-home-loading" role="status">
                  Buscando locações…
                </div>
              }
            >
              {(items) =>
                items?.length ? (
                  <section className="cs-container ms-rentals">
                    <div className="cs-hx-heading">
                      <h2>Para alugar</h2>
                      <SiteLink to={sitePath("/buscar?finalidade=aluguel", brand)}>
                        Ver todas as locações <ArrowRight size={18} />
                      </SiteLink>
                    </div>
                    <div className="cs-hx-more-grid">
                      {items.map((p) => (
                        <HomeCard
                          key={p.id}
                          p={p}
                          variant="compact"
                          sizes={homeCardSizes(brand, "compact", items.length)}
                          renderOffscreenImages={renderOffscreenImages}
                        />
                      ))}
                    </div>
                  </section>
                ) : items === null ? (
                  <p className="cs-container cs-inline-state">
                    Não foi possível consultar as locações.{" "}
                    <SiteLink to={sitePath("/buscar?finalidade=aluguel", brand)}>
                      Tentar novamente
                    </SiteLink>
                  </p>
                ) : null
              }
            </Await>
          )}
          {visibility?.contact !== false && (
            <section className="cs-container ms-team">
              <div>
                <p className="cs-eyebrow">Equipe Morar</p>
                <h2>Vamos conhecer o imóvel?</h2>
                <p>
                  Escolha uma opção e conte qual turno funciona para você. Nossa equipe combina a
                  visita e esclarece os custos da locação.
                </p>
                <SiteLink to={sitePath("/contato", brand)}>
                  Falar com a equipe <ArrowRight size={18} />
                </SiteLink>
              </div>
              <Suspense fallback={null}>
                <Await promise={visibleHero}>
                  {(data) => (data ? <WeeklyCaption p={data.property} /> : null)}
                </Await>
              </Suspense>
            </section>
          )}
        </>
      )}

      <Await
        promise={visibleListings}
        fallback={
          <p className="cs-container cs-home-loading" role="status">
            Carregando os imóveis…
          </p>
        }
      >
        {(data) => (
          <>
            {showFeatured && (
              <section
                className="cs-container cs-hx-featured"
                aria-labelledby="cs-hx-featured-title"
              >
                <div className="cs-hx-heading">
                  <h2 id="cs-hx-featured-title">Imóveis em destaque</h2>
                  {showDistricts && <DistrictsDrawer />}
                  <SiteLink className="cs-text-link" to={sitePath("/buscar", brand)}>
                    Explorar imóveis <ArrowUpRight size={18} />
                  </SiteLink>
                </div>
                <div
                  className={`cs-hx-featured-layout${showDistricts ? "" : " is-without-districts"}`}
                >
                  {!data ? (
                    <div className="cs-inline-state" role="status">
                      <h3>Não foi possível atualizar os destaques.</h3>
                      <button
                        className="cs-button cs-button-light"
                        onClick={() => location.reload()}
                      >
                        Tentar novamente
                      </button>
                    </div>
                  ) : data.featured.length ? (
                    <div className={`cs-hx-mosaic is-count-${data.featured.length}`}>
                      {data.featured.map((p, i) => (
                        <HomeCard
                          key={p.id}
                          p={p}
                          variant={i === 0 ? "lg" : "sm"}
                          sizes={homeCardSizes(brand, i === 0 ? "lg" : "sm", data.featured.length)}
                          galleryHint={galleryHints(p.id)}
                          renderOffscreenImages={renderOffscreenImages}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="cs-inline-state">
                      <h3>Encontre seu imóvel na busca.</h3>
                      <SiteLink
                        className="cs-button cs-button-light"
                        to={sitePath("/buscar", brand)}
                      >
                        Buscar imóveis <ArrowRight size={17} />
                      </SiteLink>
                    </div>
                  )}
                  {showDistricts && <DistrictsPanel />}
                </div>
              </section>
            )}
            {!showFeatured && showDistricts && (
              <section className="cs-container cs-hx-featured" aria-label="Bairros em destaque">
                <div className="cs-hx-heading">
                  <h2>Escolha seu bairro</h2>
                  <DistrictsDrawer />
                  <SiteLink className="cs-text-link" to={sitePath("/bairros", brand)}>
                    Ver bairros
                  </SiteLink>
                </div>
                <div className="cs-hx-featured-layout is-without-districts">
                  <DistrictsPanel />
                </div>
              </section>
            )}

            {visibility?.more !== false && !!data?.more.length && (
              <section className="cs-container cs-hx-more" aria-labelledby="cs-hx-more-title">
                <div className="cs-hx-heading">
                  <h2 id="cs-hx-more-title">Mais imóveis para você</h2>
                </div>
                <div className="cs-hx-more-grid">
                  {data.more.map((p) => (
                    <HomeCard
                      key={p.id}
                      p={p}
                      variant="compact"
                      sizes={homeCardSizes(brand, "compact", data.more.length)}
                      renderOffscreenImages={renderOffscreenImages}
                    />
                  ))}
                </div>
                <div className="cs-hx-more-footer">
                  <SiteLink className="cs-button cs-button-light" to={sitePath("/buscar", brand)}>
                    Ver todos os imóveis <ArrowRight size={17} />
                  </SiteLink>
                </div>
              </section>
            )}
          </>
        )}
      </Await>
      <section className="cs-container cs-owner">
        <div>
          <h2>Anuncie seu imóvel</h2>
          <p>
            Quer vender ou alugar? Apresente seu imóvel à equipe{" "}
            {brand === "morar" ? "Morar" : "Cordial"}.
          </p>
        </div>
        <SiteLink className="cs-button" to={sitePath("/anuncie", brand)}>
          Anunciar meu imóvel <ArrowUpRight size={18} />
        </SiteLink>
      </section>
      <section className="cs-container cs-institution">
        {settings.about && <p>{settings.about}</p>}
        <SiteLink className="cs-text-link" to={sitePath("/sobre", brand)}>
          Conheça a {brand === "cordial" ? "Cordial" : "Morar"} <ArrowUpRight size={18} />
        </SiteLink>
        {brand === "morar" && (
          <SiteLink className="cs-text-link" to={sitePath("/financiamento", brand)}>
            Financiamento <ArrowUpRight size={18} />
          </SiteLink>
        )}
      </section>
      {visibility?.recent !== false && <RecentProperties />}
      {brand === "cordial" && visibility?.contact !== false && (
        <section className="cs-contact-band">
          <div className="cs-container">
            <div>
              <p className="cs-eyebrow">Conversa de gente para gente</p>
              <h2>Vamos encontrar seu lugar?</h2>
            </div>
            <SiteLink className="cs-button cs-button-white" to={sitePath("/contato", brand)}>
              Falar com a equipe <ArrowUpRight size={19} />
            </SiteLink>
          </div>
        </section>
      )}
    </>
  );
}
