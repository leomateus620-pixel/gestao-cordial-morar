import { useHydrated } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  ArrowRight,
  Bath,
  BedDouble,
  CarFront,
  Check,
  Copy,
  Expand,
  MapPin,
  Share2,
  X,
} from "lucide-react";
import {
  searchParams,
  type PublicDetail,
  type PublicVideo,
  type SiteCatalog,
} from "@/lib/cordial-site/contract";

import {
  displayArea,
  areaLabels,
  areaLabel,
  locationLabel,
  priceLabel,
  propertyPath,
  sitePath,
} from "@/lib/cordial-site/presentation";
import { ContactForm } from "./ContactForm";
import { SiteLink } from "./SiteShell";
import { getSiteBrand, type SiteBrand } from "@/lib/cordial-site/brand";
import { WhatsAppIcon } from "./SocialIcons";
import { useSite, useSiteBrand } from "@/lib/cordial-site/context";
import { FavoriteButton, PropertyCard, PropertyImage } from "./PropertyCard";

import { loadCatalog, loadVideos } from "@/lib/cordial-site/data";
import {
  photoIndexFromHash,
  propertyUrl,
  propertyWhatsapp,
  readSearchOrigin,
  readSearchOriginContext,
  trackSiteEvent,
} from "@/lib/cordial-site/experience";
import { rememberPublicProperty } from "@/lib/selecoes/recent-store";
import { VisitorSelectionButton } from "./VisitorSelectionButton";
import { PropertyVideo } from "./PropertyVideo";
import { PropertyTour } from "./PropertyTour";
import { PropertyShare } from "./PropertyShare";
import { useGalleryPhotos } from "./useGalleryPhotos";
import { audienceContactLink, measureAudienceAction } from "@/lib/site-audience/client";

const LIGHTBOX_SIZES = "(max-width: 640px) calc(100vw - 30px), calc(92vw - 180px)";

/** Mirror the mosaic and container widths so smaller tiles request smaller derivatives. */
function detailPhotoSizes(tile: number, count: number, brand: SiteBrand) {
  const mobile = brand === "cordial" ? 36 : 40;
  if (count === 1)
    return `(max-width: 640px) calc(100vw - ${mobile}px), (max-width: 1120px) calc(100vw - 64px), min(1280px, calc(100vw - 96px))`;
  return tile === 0
    ? `(max-width: 640px) calc(100vw - ${mobile}px), (max-width: 1120px) calc(64vw - 48px), min(815px, calc(64vw - 69px))`
    : `(max-width: 640px) calc(50vw - ${mobile / 2 + 4}px), (max-width: 1120px) calc(36vw - 27px), min(453px, calc(36vw - 39px))`;
}

export function DetailPage({ property: p }: { property: PublicDetail }) {
  const { settings, canonicalOrigin } = useSite();
  const visibility = settings.visibility?.detail;
  const showContact = visibility?.contact !== false;
  const brand = useSiteBrand();
  const config = getSiteBrand(brand);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [recommendations, setRecommendations] = useState<SiteCatalog | null>(null);
  const [returnTo, setReturnTo] = useState(sitePath("/buscar", brand));
  const [contactOpen, setContactOpen] = useState<"visit" | "message" | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const belowGallery = useRef<HTMLDivElement>(null);
  const [videos, setVideos] = useState<PublicVideo[]>([]);
  const galleryTrigger = useRef<HTMLButtonElement | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const shareRef = useRef<HTMLInputElement>(null);
  const [previewOrigin, setPreviewOrigin] = useState<string | null>(null);
  const photos = useGalleryPhotos({
    active: open,
    images: p.images,
    brand,
    sizes: LIGHTBOX_SIZES,
    size: "full",
  });
  const { index, move, goTo, selectImmediately } = photos;
  useEffect(() => {
    if (!canonicalOrigin) setPreviewOrigin(window.location.origin);
  }, [canonicalOrigin]);
  useEffect(() => {
    setReturnTo(readSearchOrigin(p.id, brand));
    if (brand !== "cordial") return;
    rememberPublicProperty(p.id, brand);
    trackSiteEvent("property_open", { propertyId: p.id, reference: p.reference, source: "detail" });
  }, [p.id, p.city, p.type, p.operation, p.reference, brand]);
  useEffect(() => {
    let abort: AbortController;
    const refresh = () => {
      abort?.abort();
      const current = new AbortController();
      abort = current;
      setRecommendations(null);
      setVideos([]);
      loadCatalog(
        { cidade: p.city ?? undefined, tipo: p.type ?? undefined, finalidade: p.operation },
        current.signal,
        brand,
      )
        .then((result) => {
          if (!current.signal.aborted) setRecommendations(result);
        })
        .catch(() => {});
      if (brand === "cordial")
        loadVideos(p.id, current.signal, brand)
          .then((result) => {
            if (!current.signal.aborted) setVideos(result);
          })
          .catch(() => {});
    };
    // No recommendation or video metadata requests until the visitor approaches the content.
    setRecommendations(null);
    setVideos([]);
    let observer: IntersectionObserver | undefined;
    const start = () => {
      observer?.disconnect();
      refresh();
      window.addEventListener(`${brand}:availability-refresh`, refresh);
    };
    if (belowGallery.current && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) start();
        },
        { rootMargin: "180px" },
      );
      observer.observe(belowGallery.current);
    } else start();
    return () => {
      observer?.disconnect();
      abort?.abort();
      window.removeEventListener(`${brand}:availability-refresh`, refresh);
    };
  }, [p.id, p.city, p.type, p.operation, brand]);
  useEffect(() => {
    if (!p.images.length) setOpen(false);
  }, [p.images.length]);
  useEffect(() => {
    setPreviewIndex(photoIndexFromHash(window.location.hash, p.images.length) ?? 0);
  }, [p.id, p.images.length]);
  useEffect(() => {
    const restorePhoto = () => {
      const requested = photoIndexFromHash(window.location.hash, p.images.length);
      if (requested !== null) {
        setPreviewIndex(requested);
        if (open) void goTo(requested);
      }
    };
    window.addEventListener("hashchange", restorePhoto);
    return () => window.removeEventListener("hashchange", restorePhoto);
  }, [p.id, p.images.length, open, goTo]);
  const url = propertyUrl(p, canonicalOrigin ?? previewOrigin ?? "", brand);
  const whatsapp = showContact ? propertyWhatsapp(p, settings.whatsapp, url) : null;
  const rent = p.operation === "aluguel";
  const area = visibility?.dimensions !== false ? displayArea(p) : null;
  const hydrated = useHydrated();
  const canSubmit = Boolean(settings.privacy?.trim());
  const visitWhatsapp = propertyWhatsapp(p, settings.whatsapp, url, true);
  const visit = !showContact ? null : canSubmit ? (
    <button
      type="button"
      className="cs-button"
      aria-haspopup="dialog"
      disabled={!hydrated}
      aria-busy={!hydrated}
      onClick={(event) => {
        returnFocus.current = event.currentTarget;
        setContactOpen("visit");
      }}
    >
      Solicitar visita <ArrowRight size={17} />
    </button>
  ) : visitWhatsapp ? (
    <a
      className="cs-button"
      href={visitWhatsapp}
      target="_blank"
      rel="noopener noreferrer"
      {...audienceContactLink(brand, "whatsapp_click", "detail", p.id)}
    >
      Solicitar visita <WhatsAppIcon width={18} height={18} />
      <span className="cs-sr-only"> pelo WhatsApp</span>
    </a>
  ) : null;
  const contactLink = whatsapp && (
    <a
      className="cs-context-wa"
      href={whatsapp}
      target="_blank"
      rel="noopener noreferrer"
      {...audienceContactLink(brand, "whatsapp_click", "detail", p.id, () => {
        if (brand === "cordial")
          trackSiteEvent("whatsapp_click", {
            propertyId: p.id,
            reference: p.reference,
            source: "detail",
          });
      })}
    >
      <WhatsAppIcon width={19} height={19} />
      Conversar no WhatsApp
    </a>
  );
  return (
    <>
      <div className="cs-container cs-detail-page">
        <nav className="cs-breadcrumb" aria-label="Caminho">
          <SiteLink to={sitePath("/", brand)}>Início</SiteLink>
          <span>/</span>
          <SiteLink to={sitePath("/buscar", brand)}>Imóveis</SiteLink>
          <span>/</span>
          <span>Ref. {p.reference}</span>
        </nav>
        <div className="cs-detail-top">
          <SiteLink
            className="cs-text-link"
            to={returnTo}
            onClick={(event) => {
              if (
                readSearchOriginContext(p.id, brand) &&
                event.button === 0 &&
                !event.ctrlKey &&
                !event.metaKey &&
                !event.shiftKey &&
                !event.altKey &&
                (!event.currentTarget.target || event.currentTarget.target === "_self")
              ) {
                event.preventDefault();
                window.history.back();
              }
            }}
          >
            <ArrowLeft size={17} />
            Voltar à busca
          </SiteLink>
          <div>
            <button
              className="cs-text-link"
              aria-label="Copiar link do imóvel"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  setMessage("Link copiado.");
                } catch {
                  setMessage("Copie o endereço abaixo para compartilhar.");
                }
              }}
            >
              <Copy size={17} />
              <span>Copiar link</span>
            </button>
            {brand === "cordial" ? (
              <PropertyShare url={url} />
            ) : (
              <button
                className="cs-text-link"
                onClick={async () => {
                  try {
                    if (navigator.share)
                      await navigator.share({
                        title: `${p.type ?? "Imóvel"} · ${config.shortName} ${p.reference}`,
                        url,
                      });
                    else {
                      await navigator.clipboard.writeText(url);
                      setMessage("Link copiado.");
                    }
                  } catch (error) {
                    if (error instanceof Error && error.name === "AbortError") return;
                    setMessage("Copie o endereço abaixo para compartilhar.");
                  }
                }}
              >
                <Share2 size={17} />
                Compartilhar
              </button>
            )}
            <FavoriteButton id={p.id} />
            {brand === "cordial" && <VisitorSelectionButton id={p.id} />}
          </div>
        </div>
        {message && (
          <div className="cs-share-feedback" role="status">
            <span>{message}</span>
            {!message.includes("copiado") && (
              <input
                ref={shareRef}
                readOnly
                value={url}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Link do imóvel"
              />
            )}
          </div>
        )}
        <div className="cs-listing-lead">
          <div className="cs-listing-summary">
            <div className="cs-listing-title">
              <p className="cs-eyebrow">
                {rent ? "Para alugar" : "À venda"} · Ref. {p.reference}
              </p>
              <h1>
                {p.type || "Imóvel"}
                {p.district ? " em " + p.district : ""}
              </h1>
              <p>{locationLabel({ ...p, district: null })}</p>
              {brand === "morar" && p.address && <p>{p.address}</p>}
              {visibility?.dimensions !== false && (
                <p className="cs-summary-facts">
                  {[
                    area && area.text + " · " + area.label,
                    p.bedrooms && p.bedrooms + " dorm.",
                    p.bathrooms && p.bathrooms + " banh.",
                    p.parking && p.parking + (p.parking === 1 ? " vaga" : " vagas"),
                  ]
                    .filter(Boolean)
                    .join("  ·  ")}
                </p>
              )}
            </div>
            <div className="cs-listing-finance">
              {rent && <h2>Quanto custa morar aqui?</h2>}
              <strong className="cs-amount">{priceLabel(p)}</strong>
              {rent ? (
                <p>Consulte os demais custos</p>
              ) : (
                brand === "cordial" && (
                  <SiteLink className="cs-text-link" to={sitePath("/financiamento", brand)}>
                    Entender o financiamento <ArrowRight size={16} />
                  </SiteLink>
                )
              )}
            </div>
            {showContact && (
              <div className="cs-listing-actions">
                {visit}
                {contactLink}
                {!canSubmit && visit && (
                  <small>Peça pelo WhatsApp. A equipe combina o horário contigo.</small>
                )}
              </div>
            )}
          </div>
          <div className="cs-gallery">
            {p.images.length ? (
              Array.from({ length: Math.min(p.images.length, 3) }, (_, tile) => {
                // Keep the approved array order; an explicit #foto-N starts this window at N.
                const i = (previewIndex + tile) % p.images.length;
                const m = p.images[i];
                return (
                  <button
                    key={m.id}
                    disabled={!hydrated}
                    className={`cs-gallery-tile cs-gallery-tile-${tile}`}
                    onClick={(e) => {
                      galleryTrigger.current = e.currentTarget;
                      selectImmediately(i);
                      setOpen(true);
                      measureAudienceAction(brand, {
                        kind: "gallery_open",
                        propertyId: p.id,
                        placement: "detail",
                      });
                      if (brand === "cordial")
                        trackSiteEvent("gallery_open", {
                          propertyId: p.id,
                          reference: p.reference,
                          source: "detail",
                        });
                    }}
                    aria-label={`Ampliar foto ${i + 1} de ${p.images.length}`}
                  >
                    <PropertyImage
                      media={m}
                      alt={`Foto ${i + 1} do imóvel ${p.reference}`}
                      size={tile === 0 ? "full" : "card"}
                      sizes={detailPhotoSizes(tile, p.images.length, brand)}
                      priority={tile === 0}
                    />
                    {tile === 0 && (
                      <span className="cs-gallery-count">
                        <Expand size={16} />
                        Ver {p.images.length} fotos
                      </span>
                    )}
                  </button>
                );
              })
            ) : p.galleryUnavailable ? (
              <div className="cs-photo-fallback" role="status">
                Fotos temporariamente indisponíveis
                <a className="cs-text-link" href="">
                  Tentar novamente
                </a>
              </div>
            ) : (
              <PropertyImage media={null} alt="" />
            )}
          </div>
        </div>
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className={`${config.themeClass} cs-dialog-overlay`} />
            <Dialog.Content
              className={`${config.themeClass} cs-lightbox`}
              onCloseAutoFocus={(e) => {
                e.preventDefault();
                galleryTrigger.current?.focus();
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") {
                  e.preventDefault();
                  move(1);
                }
                if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  move(-1);
                }
              }}
              onPointerDown={(e) => {
                if (
                  e.pointerType === "touch" &&
                  !(e.target instanceof Element && e.target.closest("button"))
                )
                  touch.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerUp={(e) => {
                const start = touch.current;
                touch.current = null;
                if (
                  start &&
                  Math.abs(e.clientX - start.x) > 50 &&
                  Math.abs(e.clientX - start.x) > Math.abs(e.clientY - start.y) * 1.4
                )
                  move(e.clientX < start.x ? 1 : -1);
              }}
              onPointerCancel={() => {
                touch.current = null;
              }}
            >
              <Dialog.Title>Imóvel {p.reference} · Galeria</Dialog.Title>
              <Dialog.Description>
                Use as setas do teclado ou deslize para navegar. Escape fecha a galeria.
              </Dialog.Description>
              <Dialog.Close className="cs-icon-button cs-dialog-close" aria-label="Fechar galeria">
                <X />
              </Dialog.Close>
              <div className="cs-lightbox-stage">
                <button
                  className="cs-icon-button"
                  onClick={() => move(-1)}
                  aria-label="Foto anterior"
                >
                  <ArrowLeft />
                </button>
                {photos.current && (
                  <PropertyImage
                    media={photos.current}
                    alt={`Foto ${index + 1} do imóvel ${p.reference}`}
                    size="full"
                    sizes={LIGHTBOX_SIZES}
                    priority
                    onImageReady={photos.onImageReady}
                  />
                )}
                <button
                  className="cs-icon-button"
                  onClick={() => move(1)}
                  aria-label="Próxima foto"
                >
                  <ArrowRight />
                </button>
              </div>
              <p className="cs-photo-counter" aria-live="polite">
                {index + 1} / {p.images.length}
                {photos.pending?.status === "loading" && <span> · Carregando…</span>}
                {photos.pending?.status === "failed" && (
                  <button className="cs-photo-retry" type="button" onClick={photos.retry}>
                    Tentar carregar foto {photos.pending.index + 1} novamente
                  </button>
                )}
              </p>
              <div className="cs-thumbnails">
                {p.images.map((m, i) =>
                  Math.abs(i - index) <= 3 ? (
                    <button
                      aria-label={`Ver foto ${i + 1}`}
                      aria-current={index === i ? "true" : undefined}
                      key={m.id}
                      onClick={() => void goTo(i)}
                    >
                      <PropertyImage media={m} alt="" size="thumb" />
                    </button>
                  ) : null,
                )}
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <div
          ref={belowGallery}
          className={`cs-detail-layout${showContact ? "" : " is-without-contact"}`}
        >
          <div>
            {visibility?.dimensions !== false && (
              <div className="cs-detail-attributes">
                {[
                  [BedDouble, p.bedrooms, p.bedrooms === 1 ? "Dormitório" : "Dormitórios"],
                  [Bath, p.bathrooms, p.bathrooms === 1 ? "Banheiro" : "Banheiros"],
                  [BedDouble, p.suites, p.suites === 1 ? "Suíte" : "Suítes"],
                  [CarFront, p.parking, p.parking === 1 ? "Vaga" : "Vagas"],
                ].map(([Icon, value, label]) => {
                  const I = Icon as typeof Bath;
                  return value != null && (brand === "morar" || Number(value) > 0) ? (
                    <div key={String(label)}>
                      <I size={26} strokeWidth={1.4} />
                      <strong>{String(value)}</strong>
                      <span>{String(label)}</span>
                    </div>
                  ) : null;
                })}
              </div>
            )}
            {visibility?.dimensions !== false &&
              Object.values(p.areas).some((v) => v != null && v > 0) && (
                <section className="cs-detail-section">
                  <h2>Áreas do imóvel</h2>
                  <dl className="cs-area-grid">
                    {Object.entries(p.areas)
                      .filter(([, v]) => v != null && v > 0)
                      .map(([k, v]) => (
                        <div key={k}>
                          <dt>{areaLabels[k as keyof typeof areaLabels]}</dt>
                          <dd>{areaLabel(v!)}</dd>
                        </div>
                      ))}
                  </dl>
                </section>
              )}
            {brand === "cordial" &&
              videos.map((video) => <PropertyVideo key={video.id} video={video} />)}
            <PropertyTour key={p.id} publicId={p.id} available={p.hasTour} />
            {visibility?.description !== false && (
              <section className="cs-detail-section">
                <p className="cs-eyebrow">Conheça os detalhes</p>
                <h2>Sobre o imóvel</h2>
                <div className="cs-prose">
                  {(
                    p.description ||
                    "A descrição deste imóvel ainda não foi disponibilizada. Nossa equipe pode ajudar com mais informações."
                  )
                    .split(/\n\s*\n|\n/)
                    .filter(Boolean)
                    .map((paragraph, i) => (
                      <p key={i}>{paragraph}</p>
                    ))}
                </div>
              </section>
            )}
            {visibility?.features !== false &&
              (p.features.length > 0 ||
                p.furnished === true ||
                (!rent && p.financing === true) ||
                p.exchange === true ||
                !!p.stage) && (
                <section className="cs-detail-section">
                  <h2>Características</h2>
                  <ul className="cs-features">
                    {[
                      ...p.features,
                      ...(p.furnished === true ? ["Mobiliado"] : []),
                      ...(!rent && p.financing === true ? ["Aceita financiamento"] : []),
                      ...(p.exchange === true ? ["Aceita permuta"] : []),
                    ].map((f, i) => (
                      <li key={`${f}-${i}`}>
                        <Check size={17} />
                        {f}
                      </li>
                    ))}
                  </ul>
                  {p.stage && <p>Estágio: {p.stage}</p>}
                </section>
              )}
            {p.city && p.district && (
              <section className="cs-detail-section cs-local">
                <p className="cs-eyebrow">{p.city}</p>
                <h2>{p.district}</h2>
                <SiteLink
                  className="cs-text-link"
                  to={sitePath(
                    "/buscar?" +
                      searchParams({ cidade: p.city, bairro: p.district, finalidade: p.operation }),
                    brand,
                  )}
                >
                  Ver imóveis {rent ? "para alugar" : "à venda"} nesta região{" "}
                  <ArrowRight size={18} />
                </SiteLink>
                <SiteLink className="cs-text-link" to={sitePath("/bairros", brand)}>
                  Explorar outros bairros
                </SiteLink>
              </section>
            )}
          </div>
          {showContact && (
            <aside id="fale-sobre-imovel" className="cs-detail-contact">
              <div className="cs-contact-panel">
                <p className="cs-eyebrow">Gostou deste lugar?</p>
                <h2>{p.responsible?.name ?? `Equipe ${config.shortName}`}</h2>
                {p.responsible?.photoUrl && (
                  <img
                    className="cs-responsible-photo"
                    src={p.responsible.photoUrl}
                    alt={p.responsible.name}
                    width={64}
                    height={64}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                )}
                {p.responsible?.role && <p>{p.responsible.role}</p>}
                <p>
                  Informe a referência {p.reference} para conversar sobre{" "}
                  {rent ? "o aluguel e os encargos" : "a compra"} ou combinar uma visita.
                </p>
                {settings.creci && <p>{settings.creci}</p>}
                {settings.address && (
                  <p>
                    Escritório da {config.shortName} · {settings.address}
                  </p>
                )}
                {settings.hours && <p>{settings.hours}</p>}
                {contactLink}
                {canSubmit && (
                  <button
                    className="cs-button cs-button-light"
                    onClick={(event) => {
                      returnFocus.current = event.currentTarget;
                      setContactOpen("message");
                    }}
                  >
                    Enviar uma mensagem
                  </button>
                )}
                <SiteLink className="cs-text-link" to={sitePath("/contato", brand)}>
                  Atendimento da {config.shortName} <ArrowRight size={16} />
                </SiteLink>
              </div>
            </aside>
          )}
        </div>
        {recommendations &&
          recommendations.items.filter((x) => x.id !== p.id && x.operation === p.operation).length >
            0 && (
            <section className="cs-section">
              <div className="cs-section-heading">
                <div>
                  <p className="cs-eyebrow">Continue explorando</p>
                  <h2>Outros imóveis para conhecer.</h2>
                  <p>Mesma finalidade, cidade e tipo, quando informados.</p>
                </div>
              </div>
              <div className="cs-property-grid">
                {recommendations.items
                  .filter((x) => x.id !== p.id && x.operation === p.operation)
                  .slice(0, 3)
                  .map((x) => (
                    <PropertyCard key={x.id} property={x} placement="recommendations" />
                  ))}
              </div>
            </section>
          )}
      </div>
      {visit && (
        <div className="cs-mobile-contact">
          <strong>{priceLabel(p)}</strong>
          {visit}
        </div>
      )}
      {showContact && canSubmit && (
        <Dialog.Root
          open={!!contactOpen}
          onOpenChange={(open) => {
            if (!open) setContactOpen(null);
          }}
        >
          <Dialog.Portal>
            <Dialog.Overlay className={`${config.themeClass} cs-dialog-overlay`} />
            <Dialog.Content
              className={`${config.themeClass} cs-drawer cs-contact-drawer`}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                returnFocus.current?.focus();
              }}
            >
              <Dialog.Title>
                {contactOpen === "visit" ? "Solicitar visita" : "Enviar mensagem"}
              </Dialog.Title>
              <Dialog.Description>
                {config.shortName} · Ref. {p.reference} · {rent ? "Aluguel" : "Venda"}
                <br />
                {contactOpen === "visit"
                  ? "Indique sua preferência. O horário será combinado pela equipe."
                  : "A equipe vai entrar em contato contigo."}
              </Dialog.Description>
              <Dialog.Close
                className="cs-icon-button cs-dialog-close"
                aria-label="Fechar formulário"
              >
                <X />
              </Dialog.Close>
              <ContactForm kind="interesse" property={p} visit={contactOpen === "visit"} />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </>
  );
}
