import { useHydrated } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Mail, MapPin, Phone, ArrowRight } from "lucide-react";
import {
  defaultSearch,
  searchParams,
  type SiteFacets,
  type SitePage,
  type SiteSearch,
} from "@/lib/cordial-site/contract";
import { loadFacets } from "@/lib/cordial-site/data";
import { districtIndex } from "@/lib/cordial-site/district-index";
import { latestRequest, searchQueryKey } from "@/lib/cordial-site/search-state";
import { sitePath } from "@/lib/cordial-site/presentation";
import { SiteLink } from "./SiteShell";
import { getSiteBrand } from "@/lib/cordial-site/brand";
import { WhatsAppIcon, InstagramIcon } from "./SocialIcons";
import { useSite, useSiteBrand } from "@/lib/cordial-site/context";
import { whatsappNumber } from "@/lib/cordial-site/experience";
import { ContactForm } from "./ContactForm";
import { audienceContactLink } from "@/lib/site-audience/client";
import { PageIntro } from "./PageIntro";
export { PageIntro } from "./PageIntro";
export function ContactPage({ capture = false }: { capture?: boolean }) {
  const { settings } = useSite();
  const brand = useSiteBrand();
  const config = getSiteBrand(brand);
  const number = whatsappNumber(settings.whatsapp);
  const message = capture
    ? "?text=" + encodeURIComponent(`Olá! Quero anunciar meu imóvel com a ${config.shortName}.`)
    : "";
  return (
    <div className="cs-container cs-content-page">
      <PageIntro
        eyebrow={capture ? "Seu imóvel, novos caminhos" : "Estamos por perto"}
        title={capture ? "Anuncie seu imóvel" : `Fale com a ${config.shortName}`}
        description={
          capture
            ? `Conte um pouco sobre o imóvel que você quer vender ou alugar. A equipe ${config.shortName} vai conversar contigo sobre a avaliação e o material para divulgação.`
            : `Conte à ${config.shortName} o que você procura. Nossa equipe está por perto para ajudar.`
        }
      />
      <div className="cs-contact-layout">
        <div className="cs-contact-information">
          <h2>Fale com a {config.shortName}</h2>
          {settings.phone && (
            <a
              {...audienceContactLink(brand, "phone_click", "contact")}
              href={`tel:${settings.phone.replace(/[^+\d]/g, "")}`}
            >
              <Phone />
              {settings.phone}
            </a>
          )}
          {settings.email && (
            <a
              {...audienceContactLink(brand, "email_click", "contact")}
              href={`mailto:${settings.email}`}
            >
              <Mail />
              {settings.email}
            </a>
          )}
          {settings.address && (
            <p>
              <MapPin />
              {settings.address}
            </p>
          )}
          {settings.creci && <p>{settings.creci}</p>}
          {settings.hours && <p>{settings.hours}</p>}
          {number && (
            <a
              className="cs-text-link"
              href={`https://wa.me/${number}${message}`}
              target="_blank"
              rel="noopener noreferrer"
              {...audienceContactLink(brand, "whatsapp_click", "contact")}
            >
              <WhatsAppIcon width={22} height={22} /> Conversar no WhatsApp{" "}
              <ArrowUpRight size={18} />
            </a>
          )}
          {settings.instagram && (
            <a
              className="cs-text-link"
              href={settings.instagram}
              target="_blank"
              rel="noopener noreferrer"
            >
              <InstagramIcon width={22} height={22} />
              Acompanhe a {config.shortName} no Instagram
              <ArrowUpRight size={18} />
            </a>
          )}
          <div className="cs-contact-brand">
            <img src={config.logo} width={config.logoWidth} height={config.logoHeight} alt="" />
            <p>{settings.tagline}</p>
          </div>
        </div>
        <div className="cs-contact-panel">
          {settings.privacy?.trim() ? (
            <>
              <h2>{capture ? "Apresente seu imóvel" : "Deixe sua mensagem"}</h2>
              <ContactForm kind={capture ? "captacao" : "contato"} />
            </>
          ) : (
            <>
              <h2>{capture ? "O que informar à equipe" : "Como podemos ajudar?"}</h2>
              <p>
                {capture
                  ? "Informe o tipo de imóvel, a cidade e se quer vender ou alugar. A equipe vai orientar os próximos passos antes da publicação."
                  : "Se tiver um imóvel em mente, informe o código do anúncio e o melhor turno para conversar."}
              </p>
              <p>
                Formulário temporariamente indisponível. Use os canais de atendimento desta página.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
export function EditorialPage({ slug, content }: { slug: string; content: SitePage | null }) {
  const { settings } = useSite();
  const brand = useSiteBrand();
  const config = getSiteBrand(brand);
  const titles: Record<string, [string, string]> = {
    sobre: [
      `A ${config.shortName}`,
      brand === "morar" ? "Seu lugar, uma nova história." : "Sentir-se em casa. Em cada escolha.",
    ],
    financiamento: ["Planeje seu próximo passo", "Financiamento imobiliário."],
    correspondente: [`Conte com a ${config.shortName}`, "Correspondente bancário."],
    privacidade: ["Seus dados, suas escolhas", "Política de Privacidade."],
  };
  const [eyebrow, title] = titles[slug] ?? ["Informações", content?.title ?? "Conteúdo"];
  const body =
    slug === "privacidade"
      ? settings.privacy
      : content?.body || (slug === "sobre" ? settings.about : "");
  return (
    <div className="cs-container cs-content-page">
      <PageIntro eyebrow={eyebrow} title={content?.title ?? title} description={content?.summary} />
      <div className="cs-editorial-layout">
        <article className="cs-prose">
          {body && slug === "privacidade"
            ? body.split(/\n{2,}/).map((block, i) => {
                const [first, ...rest] = block.trim().split("\n");
                const heading = first.startsWith("## ") ? first.slice(3).trim() : null;
                const text = (heading ? rest : [first, ...rest]).join("\n").trim();
                return (
                  <section key={i}>
                    {heading && <h2>{heading}</h2>}
                    {text && <p style={{ whiteSpace: "pre-line" }}>{text}</p>}
                  </section>
                );
              })
            : body ||
              (brand === "cordial" && (slug === "financiamento" || slug === "correspondente") ? (
                <>
                  <h2>
                    {slug === "financiamento"
                      ? "Quanto cabe no seu planejamento?"
                      : "Prepare a conversa com o correspondente"}
                  </h2>
                  <p>
                    Separe a referência do imóvel, o valor disponível para a entrada e a parcela que
                    cabe no seu orçamento. A equipe pode orientar você sobre a documentação e os
                    próximos passos.
                  </p>
                  <p>
                    Confirme as taxas, o prazo e as condições diretamente com a instituição
                    financeira. O crédito depende da análise do banco.
                  </p>
                  <SiteLink className="cs-button" to={sitePath("/contato", brand)}>
                    Pedir orientação <ArrowUpRight size={18} />
                  </SiteLink>
                </>
              ) : (
                <>
                  <h2>Vamos conversar sobre isso?</h2>
                  <p>
                    {slug === "privacidade"
                      ? "A política de privacidade está em preparação. O formulário de contato ficará indisponível até sua publicação."
                      : "As informações desta página ainda não foram publicadas. Nossa equipe pode orientar você pelos canais disponíveis."}
                  </p>
                </>
              ))}
          {slug === "privacidade" && (
            <section>
              <h2>Recomendações pra ti</h2>
              <p>
                Você pode consultar sugestões sem ativar a apresentação automática. Se permitir essa
                opção, usamos filtros, favoritos e imóveis vistos nesta visita para escolher até
                três opções. Um modelo pode ordenar as opções com dados estruturados dos imóveis,
                sem receber seu contato ou o texto que você digita.
              </p>
              <p>
                A escolha fica neste navegador e vale só para este site. Guardamos os critérios e
                códigos da seleção para consultá-la novamente e a data da apresentação para evitar
                repetições por 30 dias. No atalho Recomendações pra ti, você pode limpar a lista e
                desligar a abertura automática. Medimos exibições, aberturas, fechamentos e cliques
                para avaliar se as sugestões ajudam.
              </p>
              <h2>Quais dados coletamos ao navegar</h2>
              <p>
                Para entender quais imóveis e páginas interessam mais, medimos de forma automática
                como o site é usado: páginas visitadas, buscas, imóveis vistos e cliques em contato
                (WhatsApp, telefone e formulário), além da origem da visita (Google, redes sociais
                ou link direto), do tipo de aparelho e do navegador.
              </p>
              <p>
                Esses dados são usados só para melhorar o site e o atendimento. Não usamos essa
                medição para anúncios e não vendemos dados. Os dados que você digita no formulário
                de contato não entram nessa medição.
              </p>
              <p>
                Para pedir acesso ou exclusão dos seus dados, use o e-mail de contato informado
                nesta política.
              </p>
            </section>
          )}
          {slug === "financiamento" && settings.links.length > 0 && (
            <div className="cs-service-links">
              {settings.links.map((l) => (
                <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer">
                  {l.label}
                  <ArrowUpRight size={18} />
                </a>
              ))}
            </div>
          )}
        </article>
        <aside className="cs-editorial-aside">
          <span className="cs-eyebrow">Seu próximo capítulo</span>
          <h2>Conte com a proximidade da {config.shortName}.</h2>
          <SiteLink to={sitePath("/contato")} className="cs-button">
            Fale com a equipe <ArrowUpRight size={18} />
          </SiteLink>
          <SiteLink to={sitePath("/buscar")} className="cs-text-link">
            Explore os imóveis <ArrowRight size={18} />
          </SiteLink>
        </aside>
      </div>
    </div>
  );
}
export function DistrictsPage({ pages }: { pages: SitePage[] }) {
  const brand = useSiteBrand();
  const { facets, available } = useSite();
  const hydrated = useHydrated();
  const [text, setText] = useState("");
  const [city, setCity] = useState("");
  const [operation, setOperation] = useState<"" | "venda" | "aluguel">("");
  const [type, setType] = useState("");
  const [order, setOrder] = useState("nome");
  const [retry, setRetry] = useState(0);
  const criteria: SiteSearch = {
    ...defaultSearch,
    cidade: city || undefined,
    finalidade: operation || undefined,
    tipo: type || undefined,
  };
  const key = searchQueryKey(criteria, true);
  const [confirmed, setConfirmed] = useState<{
    key: string;
    facets: SiteFacets;
    criteria: SiteSearch;
  }>({ key, facets, criteria });
  const [failure, setFailure] = useState<string | null>(null);
  const requests = useRef(latestRequest());
  useEffect(() => {
    if (key === searchQueryKey(defaultSearch, true) && retry === 0) {
      setConfirmed({ key, facets, criteria: defaultSearch });
      return;
    }
    const requestTracker = requests.current;
    const sequence = requestTracker.next();
    const abort = new AbortController();
    setFailure(null);
    const requested = { ...defaultSearch, ...Object.fromEntries(JSON.parse(key)) };
    void loadFacets(requested, abort.signal, brand)
      .then((result) => {
        if (!abort.signal.aborted && requestTracker.current(sequence))
          setConfirmed({ key, facets: result, criteria: requested });
      })
      .catch(() => {
        if (!abort.signal.aborted && requestTracker.current(sequence)) setFailure(key);
      });
    return () => {
      abort.abort();
      requestTracker.invalidate();
    };
  }, [key, retry, facets, brand]);
  const pending = key !== confirmed.key && failure !== key;
  const filterDistricts = useMemo(
    () => districtIndex(confirmed.facets.districts, order),
    [confirmed.facets.districts, order],
  );
  const districts = filterDistricts(text);
  return (
    <div className="cs-container cs-content-page cs-district-directory">
      <PageIntro
        eyebrow="Perto do que importa"
        title={brand === "morar" ? "Em que bairro você quer morar?" : "Bairros e loteamentos"}
        description="Escolha a cidade e veja as opções de compra e aluguel em cada bairro ou loteamento."
      />
      {!available && (
        <p role="alert">
          Não foi possível consultar os bairros.{" "}
          <button className="cs-text-link" onClick={() => location.reload()}>
            Tentar novamente
          </button>
        </p>
      )}
      <div className="cs-directory-controls" data-await-controls={!hydrated ? "" : undefined}>
        <label className="cs-field">
          <span>Buscar bairro ou loteamento</span>
          <input
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Nome da região ou cidade"
          />
        </label>
        <label className="cs-field">
          <span>Cidade</span>
          <select value={city} onChange={(event) => setCity(event.target.value)}>
            <option value="">Todas as cidades</option>
            {facets.cities.map((item) => (
              <option key={item.value} value={item.value}>
                {item.value}
              </option>
            ))}
          </select>
        </label>
        <label className="cs-field">
          <span>Finalidade</span>
          <select
            value={operation}
            onChange={(event) => setOperation(event.target.value as typeof operation)}
          >
            <option value="">Comprar ou alugar</option>
            <option value="venda">Comprar</option>
            <option value="aluguel">Alugar</option>
          </select>
        </label>
        <label className="cs-field">
          <span>Tipo de imóvel</span>
          <select value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">Todos os tipos</option>
            {facets.types.map((item) => (
              <option key={item.value} value={item.value}>
                {item.value}
              </option>
            ))}
          </select>
        </label>
        <label className="cs-field">
          <span>Ordenar regiões</span>
          <select value={order} onChange={(event) => setOrder(event.target.value)}>
            <option value="nome">Nome A–Z</option>
            <option value="quantidade">Quantidade de imóveis</option>
          </select>
        </label>
      </div>
      <p role="status" className="cs-directory-status">
        {pending
          ? "Atualizando as regiões. Abaixo, o último recorte confirmado."
          : `${districts.length} ${districts.length === 1 ? "região encontrada" : "regiões encontradas"}. Quantidades de imóveis públicos no recorte confirmado.`}
      </p>
      {failure === key && (
        <p className="cs-inline-state" role="alert">
          Não foi possível atualizar as regiões. O recorte anterior foi preservado.{" "}
          <button type="button" onClick={() => setRetry((value) => value + 1)}>
            Tentar novamente
          </button>
        </p>
      )}
      <div className="cs-district-grid" aria-busy={pending}>
        {districts.map((district) => (
          <SiteLink
            className="cs-district-card"
            key={`${district.city}:${district.value}`}
            to={sitePath(
              `/buscar?${searchParams({ ...confirmed.criteria, cidade: district.city, bairro: district.value, pagina: 1 })}`,
            )}
          >
            <div>
              <small>{district.city}</small>
              <h2>{district.value}</h2>
              <span>
                {district.count}{" "}
                {district.count === 1 ? "imóvel disponível" : "imóveis disponíveis"}
              </span>
            </div>
            <ArrowUpRight />
          </SiteLink>
        ))}
      </div>
      {available && !pending && districts.length === 0 && (
        <p className="cs-inline-state">
          Nenhuma região corresponde a este recorte. Ajuste a busca ou remova um filtro.
        </p>
      )}
      {pages.length > 0 && (
        <section className="cs-section">
          <h2>Conheça a região</h2>
          {pages.map((page) => (
            <SiteLink
              className="cs-article-card"
              key={page.slug}
              to={sitePath(`/informacoes/${page.slug}`)}
            >
              <h3>{page.title}</h3>
              <p>{page.summary}</p>
              <ArrowUpRight />
            </SiteLink>
          ))}
        </section>
      )}
    </div>
  );
}
export function NewsPage({ pages }: { pages: SitePage[] }) {
  const config = getSiteBrand(useSiteBrand());
  return (
    <div className="cs-container cs-content-page">
      <PageIntro
        eyebrow="Conexões e novidades"
        title="O que acontece por aqui."
        description={`Notícias e conteúdos publicados pela equipe ${config.shortName}.`}
      />
      {pages.length ? (
        <div className="cs-news-grid">
          {pages.map((p) => (
            <SiteLink className="cs-article-card" key={p.slug} to={sitePath(`/noticias/${p.slug}`)}>
              {p.publishedAt && (
                <time dateTime={p.publishedAt}>
                  {new Date(p.publishedAt).toLocaleDateString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                  })}
                </time>
              )}
              <h2>{p.title}</h2>
              <p>{p.summary}</p>
              <span>
                Ler conteúdo <ArrowUpRight />
              </span>
            </SiteLink>
          ))}
        </div>
      ) : (
        <div className="cs-inline-state">
          <h2>Novas histórias vêm por aí.</h2>
          <p>Ainda não há notícias publicadas. Enquanto isso, explore nossos imóveis.</p>
          <SiteLink to={sitePath("/buscar")} className="cs-text-link">
            Encontre seu próximo endereço <ArrowRight size={18} />
          </SiteLink>
        </div>
      )}
    </div>
  );
}
export { FavoritesPage } from "./FavoritesPage";
