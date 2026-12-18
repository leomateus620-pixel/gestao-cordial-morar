import { mobiliadoLabel } from "@/lib/imoveis/mobiliado";
import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { markCatalogReturn, readCatalogSearch } from "@/lib/imoveis/search-memory";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Bath,
  Bed,
  Car,
  Lock,
  ExternalLink,
  Map as MapIcon,
  Loader2,
  MapPin,
  Maximize2,
  Pencil,
  Trash2,
} from "lucide-react";
import { RequireModuleAccess } from "@/components/auth/RequireModuleAccess";
import { ArchivePropertyDialog } from "@/components/imoveis/ArchivePropertyDialog";
import { PublicLinkButtons } from "@/components/imoveis/CopyPublicLinkButton";
import { DeletePropertyDialog } from "@/components/imoveis/DeletePropertyDialog";
import { PropertyCaptionButtons } from "@/components/imoveis/PropertyCaptionButtons";
import { PropertyGallery } from "@/components/imoveis/PropertyGallery";
import { usePropertyMedia } from "@/hooks/usePropertyMedia";
import { PropertyMapsCard } from "@/components/imoveis/PropertyMapsCard";
import { PropertyPublishPanel } from "@/components/imoveis/PropertyPublishPanel";
import { PropertyHistoryTimeline } from "@/components/imoveis/PropertyHistoryTimeline";
import { EmptyState } from "@/components/shared/empty-state";
import { usePropertyDetail } from "@/hooks/useImoveis";
import { useSession } from "@/lib/auth-mock";
import { canArchiveProperty, isAdminUser } from "@/lib/access-control";
import { ArchiveProgressBanner } from "@/components/imoveis/ArchiveProgressBanner";
import { hasInternalSiteNotes } from "@/lib/imobibrasil/serializers";
import { brl } from "@/lib/format";
import {
  formatArea,
  propertyLocalidade,
  type PropertyDetail,
} from "@/types/property";

export const Route = createFileRoute("/_app/imoveis/$imovelId/")({
  head: () => ({
    meta: [
      { title: "Ficha do imóvel — Gestão Cordial" },
      {
        name: "description",
        content: "Ficha completa do imóvel com fotos, dados, valores e status de publicação.",
      },
      { property: "og:title", content: "Ficha do imóvel — Gestão Cordial" },
      {
        property: "og:description",
        content: "Ficha completa do imóvel com fotos, dados, valores e status de publicação.",
      },
    ],
  }),
  component: () => (
    <RequireModuleAccess module="imoveis">
      <DetalhePage />
    </RequireModuleAccess>
  ),
});

function money(value: number | null | undefined) {
  return value === null || value === undefined ? null : brl(value);
}

/** Campo interno: sempre visível, mostra "Não informado" quando vazio. */
function InternalField({ label, value }: { label: string; value: React.ReactNode }) {
  const empty = value === null || value === undefined || value === "";
  return (
    <div>
      <p className="text-xs text-foreground/45">{label}</p>
      <p className={`mt-0.5 text-sm ${empty ? "text-foreground/35" : "font-medium"}`}>
        {empty ? "Não informado" : value}
      </p>
    </div>
  );
}

/** Renderiza apenas quando há dado — campos vazios não ocupam espaço. */
function Field({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div>
      <p className="text-xs text-foreground/45">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-white/60 bg-white/60 p-5 shadow-[0_10px_30px_-16px_rgba(23,27,33,0.15)] backdrop-blur-xl">
      <h2 className="mb-4 text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function DetalhePage() {
  const router = useRouter();
  const [backSearch, setBackSearch] = useState<Record<string, unknown>>({});
  const [cameFromCatalog, setCameFromCatalog] = useState(false);
  useEffect(() => {
    setBackSearch(readCatalogSearch() ?? {});
    setCameFromCatalog(Boolean(markCatalogReturn()));
  }, []);
  const { imovelId } = Route.useParams();
  const session = useSession();
  const isAdmin = isAdminUser(session);
  const query = usePropertyDetail(imovelId);
  const media = usePropertyMedia(imovelId);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  
  

  if (query.isPending) {
    return (
      <div className="grid place-items-center py-20 text-foreground/45">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <EmptyState
        title="Imóvel indisponível"
        description={
          (query.error as Error)?.message ??
          "Este imóvel não existe mais no catálogo ou você não tem permissão para vê-lo."
        }
      />
    );
  }

  const imovel: PropertyDetail = query.data;
  const gallery = media.gallery.data
    ? media.photos.flatMap(({ image }) => image ? [image] : [])
    : imovel.images;
  const localidade = propertyLocalidade(imovel);
  const address = imovel.localizacaoExibida ?? localidade;

  const facts = [
    imovel.dormitorios ? { icon: Bed, text: `${imovel.dormitorios} dorm.` } : null,
    imovel.banheiros ? { icon: Bath, text: `${imovel.banheiros} banh.` } : null,
    imovel.vagas ? { icon: Car, text: `${imovel.vagas} vagas` } : null,
    formatArea(imovel.areaPrincipal, imovel.areaPrincipalUnidade)
      ? { icon: Maximize2, text: formatArea(imovel.areaPrincipal, imovel.areaPrincipalUnidade) }
      : null,
  ].filter(Boolean) as Array<{ icon: typeof Bed; text: string }>;

  const boolLabel = (v: boolean | null | undefined) =>
    v === null || v === undefined ? null : v ? "Sim" : "Não";


  // O Maps usa o melhor endereço disponível: rua completa, senão bairro/cidade,
  // senão a localização exibida do anúncio. Assim o botão vale para todo imóvel.
  const enderecoCompleto = [
    [imovel.logradouro, imovel.numero, imovel.complemento].filter(Boolean).join(", "),
    imovel.bairro,
    imovel.cidade,
    imovel.uf,
  ]
    .filter(Boolean)
    .join(" - ");
  const enderecoMaps =
    enderecoCompleto ||
    [imovel.bairro, imovel.cidade, imovel.uf].filter(Boolean).join(" - ") ||
    imovel.localizacaoExibida ||
    localidade ||
    "";
  const mapsUrl = enderecoMaps
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoMaps)}`
    : null;
  const isArchived = Boolean(imovel.archivedAt);
  const isArchiving = imovel.removalState === "pending_archive";

  const hasLocationDetails =
    imovel.cep || imovel.logradouro || imovel.numero || imovel.complemento || imovel.zona || imovel.regiao;

  const hasAreas =
    imovel.areaTotal || imovel.areaUtil || imovel.areaConstruida || imovel.areaTerreno;

  const hasExtraCharacteristics = imovel.suites || imovel.salas || mobiliadoLabel(imovel.mobiliado) !== null;

  const hasValues =
    imovel.valorIptu ||
    imovel.valorCondominio ||
    imovel.aceitaFinanciamento ||
    imovel.permuta ||
    imovel.disponibilidade;

  const hasDocs =
    imovel.origemCaptacao ||
    imovel.exclusividade ||
    imovel.autorizacao ||
    imovel.escriturada ||
    imovel.averbada ||
    imovel.comPlaca;

  return (
    <div className="space-y-5 pb-10">
      {/* Ações no topo */}
      <div className="flex items-center gap-3">
        <Link
          to="/imoveis"
          search={backSearch}
          onClick={(event) => {
            // Veio da busca: volta no histórico (mantém filtros, página e rolagem).
            if (cameFromCatalog && window.history.length > 1) {
              event.preventDefault();
              router.history.back();
            }
          }}
          className="glass-panel inline-flex size-10 items-center justify-center rounded-full"
          aria-label="Voltar para o catálogo"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          <PublicLinkButtons
            links={imovel.publications
              .filter((p) => p.publicUrl && p.status !== "draft" && p.status !== "unpublished")
              .map((p) => ({ provider: p.provider, url: p.publicUrl }))}
          />
          <Link
            to="/imoveis/$imovelId/editar"
            params={{ imovelId }}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow-md shadow-primary/25"
          >
            <Pencil className="size-3.5" /> Editar
          </Link>
          {canArchiveProperty(session) && (
          <button
            type="button"
            onClick={() => setArchiveOpen(true)}
            aria-label={isArchived ? "Reativar imóvel" : "Arquivar imóvel"}
            title={
              isArchived
                ? "Reativar imóvel"
                : "Arquivar imóvel (sai dos sites e fica guardado aqui)"
            }
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-white/60 bg-white/70 px-3 text-xs font-semibold text-foreground/70 transition hover:text-foreground"
          >
            {isArchived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
            <span>{isArchived ? "Reativar" : "Arquivar"}</span>
          </button>
          )}
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            aria-label="Excluir imóvel"
            title="Excluir imóvel"
            className="inline-flex size-9 items-center justify-center rounded-full border border-destructive/25 bg-destructive/10 text-destructive transition hover:bg-destructive/20"
          >
            <Trash2 className="size-4" />
          </button>
        </span>
      </div>

      {(isArchived || isArchiving) && (
        <ArchiveProgressBanner propertyId={imovelId} archived={isArchived} archiving={isArchiving} canRetry={canArchiveProperty(session)} />
      )}

      <DeletePropertyDialog imovel={imovel} open={deleteOpen} onOpenChange={setDeleteOpen} />
      <ArchivePropertyDialog imovel={imovel} open={archiveOpen} onOpenChange={setArchiveOpen} />

      {/* Hero: galeria + resumo */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <PropertyGallery
          images={gallery.map((image, index) => ({ ...image, isCover: index === 0 }))}
          alt={`Fotos do imóvel ${imovel.codigo ?? ""} em ${imovel.cidade ?? "catálogo"}`}
          editable={!isArchived}
          safeMode={media.galleryMode === "safe" && Boolean(media.gallery.data)}
          onMove={(key, destination) => {
            const photo = gallery[destination];
            const target = media.photos.findIndex((item) => item.key === (photo?.uploadKey ?? photo?.id));
            return media.movePhoto(key, target);
          }}
          onFlushReorder={media.flushReorder}
          onSetCover={(key) => media.movePhoto(key, 0)}

        />

        <div className="flex flex-col justify-center rounded-3xl border border-white/60 bg-white/60 p-6 shadow-[0_10px_30px_-16px_rgba(23,27,33,0.15)] backdrop-blur-xl">
          <p className="text-sm font-medium text-foreground/50">
            {imovel.operacao === "venda" ? "Venda" : "Aluguel"}
            {imovel.codigo ? (
              <span className="ml-2 font-mono text-xs text-foreground/40">{imovel.codigo}</span>
            ) : null}
          </p>
          <h1 className="mt-1 text-2xl font-bold leading-tight">{imovel.tipo ?? "Imóvel"}</h1>
          {imovel.isDraft && !isArchived ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-destructive/10 p-3 text-[13px] text-destructive">
              <span className="font-semibold">Cadastro não concluído</span>
              <span className="text-foreground/65">
                Ainda não enviado aos sites. O agenciamento já salvo é mantido ao concluir.
              </span>
              <Link
                to="/imoveis/novo"
                search={{ rascunho: imovel.id }}
                className="ml-auto rounded-full bg-primary px-3 py-1.5 text-[12px] font-semibold text-primary-foreground"
              >
                Concluir cadastro
              </Link>
            </div>
          ) : null}

          {address ? (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-foreground/60">
              <MapPin className="size-4 shrink-0" />
              <span className="truncate">{address}</span>
            </p>
          ) : null}

          <p className="mt-4 text-3xl font-bold text-primary">
            {imovel.valorModo === "consulte" || imovel.valor === null ? (
              <span className="text-xl">Consulte</span>
            ) : (
              <>
                {brl(imovel.valor)}
                {imovel.operacao === "aluguel" && (
                  <span className="text-sm font-medium text-foreground/55"> /mês</span>
                )}
              </>
            )}
          </p>

          {facts.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium text-foreground/70">
              {facts.map((f, i) => (
                <span key={i} className="flex items-center gap-1.5">
                  <f.icon className="size-4" />
                  {f.text}
                </span>
              ))}
            </div>
          )}

          {imovel.descricaoImovel ? (
            <div className="mt-4">
              <p
                className={`whitespace-pre-line text-sm leading-relaxed text-foreground/70 ${
                  descExpanded ? "" : "line-clamp-[10]"
                }`}
              >
                {imovel.descricaoImovel}
              </p>
              <PropertyCaptionButtons
                propertyId={imovel.id}
                description={imovel.descricaoImovel}
                brands={imovel.publications
                  .filter((p) => p.status !== "draft" && p.status !== "unpublished")
                  .map((p) => p.provider)}
                fallbackBrand={imovel.carteira}
              />
              {imovel.descricaoImovel.length > 480 ? (
                <button
                  type="button"
                  onClick={() => setDescExpanded((v) => !v)}
                  className="mt-1.5 text-xs font-semibold text-primary hover:underline"
                >
                  {descExpanded ? "Ver menos" : "Ver descrição completa"}
                </button>
              ) : null}
            </div>
          ) : null}

          {imovel.pontosFortes ? (
            <div className="mt-3">
              <p className="whitespace-pre-line text-sm text-foreground/60">
                <span className="font-semibold text-foreground/75">Pontos fortes: </span>
                {imovel.pontosFortes}
              </p>
              {hasInternalSiteNotes(imovel.pontosFortes) ? (
                <span className="mt-1 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                  Contém anotação interna — não vai para o site
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2 pt-1">
        <span className="inline-flex items-center rounded-full bg-primary/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-primary">
          Publicado nos sites
        </span>
        <span className="text-xs text-foreground/45">
          Estes dados são enviados para Cordial e Morar.
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          {hasLocationDetails && (
            <Section title="Localização">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                <Field label="CEP" value={imovel.cep} />
                <Field label="Logradouro" value={imovel.logradouro} />
                <Field label="Número" value={imovel.numero} />
                <Field label="Complemento" value={imovel.complemento} />
                <Field label="Bairro" value={imovel.bairro} />
                <Field label="Cidade" value={imovel.cidade} />
                <Field label="UF" value={imovel.uf} />
                <Field label="Zona" value={imovel.zona} />
                <Field label="Região" value={imovel.regiao} />
              </div>
            </Section>
          )}

          {(hasExtraCharacteristics || hasAreas) && (
            <Section title="Características e áreas">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                <Field label="Suítes" value={imovel.suites} />
                <Field label="Salas" value={imovel.salas} />
                <Field
                  label={mobiliadoLabel(imovel.mobiliado) === "Semi mobiliado" ? "Mobília" : "Mobiliado"}
                  value={mobiliadoLabel(imovel.mobiliado)}
                />
                <Field label="Área total" value={formatArea(imovel.areaTotal, imovel.areaTotalUnidade)} />
                <Field label="Área útil" value={formatArea(imovel.areaUtil, imovel.areaUtilUnidade)} />
                <Field label="Área construída" value={formatArea(imovel.areaConstruida, imovel.areaConstruidaUnidade)} />
                <Field label="Área do terreno" value={formatArea(imovel.areaTerreno, imovel.areaTerrenoUnidade)} />
              </div>
            </Section>
          )}
        </div>

        <div className="space-y-5">
          {hasValues && (
            <Section title="Valores e condições">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                <Field label="IPTU" value={money(imovel.valorIptu)} />
                <Field label="Condomínio" value={money(imovel.valorCondominio)} />
                <Field
                  label="Financiamento"
                  value={imovel.aceitaFinanciamento ? "Aceita" : null}
                />
                <Field label="Permuta" value={imovel.permuta ? "Aceita" : null} />
                <Field label="Disponibilidade" value={imovel.disponibilidade} />
              </div>
            </Section>
          )}

          {(imovel.nomeEmpreendimento || imovel.unidade) && (
            <Section title="Empreendimento">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                <Field label="Empreendimento" value={imovel.nomeEmpreendimento} />
                <Field label="Unidade" value={imovel.unidade} />
              </div>
            </Section>
          )}
        </div>
      </div>

      {/* Bloco interno — nunca publicado nos sites */}
      <section className="rounded-3xl border border-amber-300/60 bg-amber-50/60 p-5 shadow-[0_10px_30px_-16px_rgba(23,27,33,0.15)]">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Lock className="size-4 text-amber-700" />
          <h2 className="text-base font-semibold text-amber-900">Uso interno</h2>
          <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-700">
            Não vai para o site
          </span>
          <Link
            to="/imoveis/$imovelId/editar"
            params={{ imovelId }}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-white/70 px-3 py-1.5 text-xs font-semibold text-amber-800"
          >
            <Pencil className="size-3.5" /> Completar no cadastro
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-3">
          <InternalField label="Proprietário" value={imovel.proprietarioNome} />
          <InternalField label="Telefone do proprietário" value={imovel.proprietarioTelefone} />
          <InternalField label="E-mail do proprietário" value={imovel.proprietarioEmail} />
          {imovel.corretorNome ? (
            <InternalField label="Quem agenciou" value={imovel.corretorNome} />
          ) : (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">Quem agenciou</p>
              <p className="mt-0.5 text-sm text-amber-900">
                A preencher ·{" "}
                <Link
                  to="/imoveis/$imovelId/editar"
                  params={{ imovelId }}
                  hash="campo-corretor"
                  className="font-semibold underline underline-offset-2"
                >
                  Escolher corretor
                </Link>
              </p>
            </div>
          )}
          <InternalField label="Origem da captação" value={imovel.origemCaptacao} />
          <InternalField label="Carteira de origem" value={imovel.carteira === "cordial" ? "Cordial" : "Morar"} />
          <InternalField label="Exclusividade" value={boolLabel(imovel.exclusividade)} />
          <InternalField label="Autorização" value={boolLabel(imovel.autorizacao)} />
          <InternalField label="Escriturada" value={boolLabel(imovel.escriturada)} />
          <InternalField label="Averbada" value={boolLabel(imovel.averbada)} />
          <InternalField label="Com placa" value={boolLabel(imovel.comPlaca)} />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800/70">
              Informações internas
            </p>
            <p className="mt-1 whitespace-pre-line text-sm text-foreground/80">
              {imovel.observacaoImovel || (
                <span className="text-foreground/35">Não informado</span>
              )}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800/70">
              Outras informações
            </p>
            <p className="mt-1 whitespace-pre-line text-sm text-foreground/80">
              {imovel.outrasInformacoes || (
                <span className="text-foreground/35">Não informado</span>
              )}
            </p>
          </div>
        </div>

        <PropertyMapsCard
          mapsUrl={imovel.localizacaoMapsUrl}
          mapsCoords={imovel.localizacaoMapsCoords}
          fallbackUrl={mapsUrl}
        />
      </section>

      <div className="space-y-5">
          <PropertyPublishPanel
            propertyId={imovel.id}
            canPublish={!isArchived && !isArchiving}
            isAdmin={isAdmin}
          />


          <PropertyHistoryTimeline
            propertyId={imovel.id}
            areaUnits={{
              area_principal: imovel.areaPrincipalUnidade,
              area_total: imovel.areaTotalUnidade,
              area_util: imovel.areaUtilUnidade,
              area_construida: imovel.areaConstruidaUnidade,
              area_terreno: imovel.areaTerrenoUnidade,
            }}
          />

          {isAdmin && (
            <details className="rounded-2xl px-2 text-xs text-foreground/40">
              <summary className="cursor-pointer select-none font-medium">
                Detalhes técnicos
              </summary>
              <div className="mt-2 space-y-1.5 pb-2">
                <p>
                  Fonte: {imovel.source}
                  {imovel.sourceCatalogPage ? ` · página ${imovel.sourceCatalogPage}` : ""} ·
                  revisão v{imovel.revision}
                  {imovel.updatedAt
                    ? ` · atualizado em ${new Date(imovel.updatedAt).toLocaleString("pt-BR")}`
                    : ""}
                </p>
                <p className="break-all font-mono text-[11px]">{imovel.sourcePropertyId}</p>
                {imovel.sourcePropertyUrl && (
                  <a
                    href={imovel.sourcePropertyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-primary/70 hover:text-primary"
                  >
                    Anúncio original <ExternalLink className="size-3" />
                  </a>
                )}
              </div>
            </details>
          )}
      </div>
    </div>
  );
}
