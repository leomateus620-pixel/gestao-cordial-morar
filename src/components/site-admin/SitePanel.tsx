import { useState, type Dispatch, type SetStateAction, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Eye, Globe, History, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getSiteBrand, type SiteBrand } from "@/lib/cordial-site/brand";
import { sitePublicHost } from "@/lib/cordial-site/domains";
import { settingsSchema, type SiteSettings } from "@/lib/cordial-site/contract";
import {
  findSitePanelProperties,
  getSitePanel,
  publishSitePanel,
} from "@/lib/cordial-site/panel.functions";
import { loadFacets } from "@/lib/cordial-site/data";
import { siteSettingsChangeSummary, siteSurfaceLabels } from "@/lib/cordial-site/panel-changes";
import { BannerEditor, FeaturedMixEditor, SearchSettingsEditor } from "./SiteContentEditors";
import { FeaturedEditor, type PropertyOption } from "./FeaturedEditor";
import { SiteGoogleSettings } from "./SiteGoogleSettings";
import { SitePanelPreview } from "./SitePanelPreview";

const panelAreas = [
  ["exibicao", "Exibição do site"],
  ["destaques", "Imóveis em destaque"],
  ["busca", "Busca e ordenação"],
] as const;
export type PanelArea = (typeof panelAreas)[number][0] | "operacao";
type Snapshot = Awaited<ReturnType<typeof getSitePanel>>;
export type BrandDraft = { revision: string; settings: SiteSettings };
type EditorProps = {
  brand: SiteBrand;
  values: SiteSettings;
  setValues: Dispatch<SetStateAction<SiteSettings>>;
};
const input = "w-full rounded-md border bg-background px-3 py-2 text-sm";

const surfaces = {
  home: {
    label: siteSurfaceLabels.home,
    fields: {
      featured: "Exibir imóveis em destaque",
      districts: "Exibir bairros na página inicial",
      more: "Exibir mais imóveis",
      recent: "Exibir imóveis recentes",
      banners: "Exibir campanhas e banners",
      contact: "Exibir chamada de contato na página inicial",
    },
  },
  results: {
    label: siteSurfaceLabels.results,
    fields: {
      reference: "Exibir o código nos cards da busca",
      characteristics: "Exibir dormitórios, banheiros, vagas e área nos cards da busca",
    },
  },
  detail: {
    label: siteSurfaceLabels.detail,
    fields: {
      dimensions: "Exibir cômodos e áreas na ficha do imóvel",
      description: "Exibir descrição do imóvel",
      features: "Exibir características e condições do imóvel",
      contact: "Exibir atendimento e atalhos de contato na ficha",
    },
  },
} as const;

function DisplaySettings({ brand, values, setValues }: EditorProps) {
  const [page, setPage] = useState<keyof typeof surfaces>("home");
  const info = surfaces[page];
  const visible = values.visibility[page] as Record<string, boolean>;
  const setText = (key: keyof SiteSettings, value: string) =>
    setValues((v) => ({ ...v, [key]: value }));
  return (
    <div className="space-y-5">
      <div role="group" aria-label="Página que será alterada" className="flex flex-wrap gap-2">
        {(Object.keys(surfaces) as (keyof typeof surfaces)[]).map((key) => (
          <Button
            type="button"
            variant={page === key ? "secondary" : "outline"}
            size="sm"
            key={key}
            aria-pressed={page === key}
            onClick={() => setPage(key)}
          >
            {surfaces[key].label}
          </Button>
        ))}
      </div>
      <fieldset className="divide-y rounded-lg border bg-card px-4">
        <legend className="sr-only">{info.label}</legend>
        {Object.entries(info.fields).map(([key, label]) => (
          <label
            key={key}
            className="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-2 text-sm"
          >
            {label}
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-primary"
              checked={visible[key]}
              onChange={(event) =>
                setValues((v) => ({
                  ...v,
                  visibility: {
                    ...v.visibility,
                    [page]: { ...v.visibility[page], [key]: event.target.checked },
                  },
                }))
              }
            />
          </label>
        ))}
      </fieldset>
      {page === "home" && <BannerEditor values={values} setValues={setValues} />}
      <details className="rounded-lg border bg-card p-4">
        <summary className="cursor-pointer font-medium">
          Identidade, contatos e links públicos
        </summary>
        <p className="my-3 text-sm text-muted-foreground">
          Os dados aparecem nas áreas de contato. Os links são exibidos na página de financiamento.
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          {(
            [
              ["brand", "Nome da imobiliária"],
              ["tagline", "Assinatura no rodapé"],
              ["phone", "Telefone"],
              ["whatsapp", "WhatsApp com país e DDD"],
              ["email", "E-mail"],
              ["address", "Endereço da imobiliária"],
              ["hours", "Horários de atendimento"],
              ["creci", "CRECI"],
              ["instagram", "Instagram"],
              ["facebook", "Facebook"],
              ["youtube", "YouTube"],
              ["tiktok", "TikTok"],
              ["linkedin", "LinkedIn"],
            ] as const
          ).map(([key, label]) => (
            <label className="space-y-1 text-sm" key={key}>
              {label}
              <input
                className={input}
                value={values[key]}
                inputMode={key === "whatsapp" ? "tel" : undefined}
                onChange={(event) => setText(key, event.target.value)}
              />
            </label>
          ))}
          {(
            [
              ["about", "Apresentação institucional"],
              ["privacy", "Política de privacidade"],
            ] as const
          ).map(([key, label]) => (
            <label className="space-y-1 text-sm md:col-span-2" key={key}>
              {label}
              <textarea
                rows={4}
                className={input}
                value={values[key]}
                onChange={(event) => setText(key, event.target.value)}
              />
            </label>
          ))}
        </div>
        <div className="mt-4 space-y-2">
          <h3 className="font-medium">Links na página de financiamento</h3>
          {values.links.map((link, index) => (
            <div key={index} className="grid gap-2 md:grid-cols-[1fr_2fr_auto]">
              <input
                className={input}
                aria-label={`Título do link ${index + 1}`}
                placeholder="Título"
                value={link.label}
                onChange={(e) =>
                  setValues((v) => ({
                    ...v,
                    links: v.links.map((l, i) =>
                      i === index ? { ...l, label: e.target.value } : l,
                    ),
                  }))
                }
              />
              <input
                className={input}
                aria-label={`Endereço do link ${index + 1}`}
                placeholder="https://"
                value={link.url}
                onChange={(e) =>
                  setValues((v) => ({
                    ...v,
                    links: v.links.map((l, i) => (i === index ? { ...l, url: e.target.value } : l)),
                  }))
                }
              />
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setValues((v) => ({ ...v, links: v.links.filter((_, i) => i !== index) }))
                }
              >
                Remover link
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={values.links.length >= 12}
            onClick={() =>
              setValues((v) => ({ ...v, links: [...v.links, { label: "", url: "" }] }))
            }
          >
            Adicionar link
          </Button>
        </div>
      </details>
      <details className="rounded-lg border bg-card p-4">
        <summary className="cursor-pointer font-medium">SEO, medição e redirecionamentos</summary>
        <AdvancedSettings brand={brand} values={values} setValues={setValues} />
      </details>
    </div>
  );
}

function AdvancedSettings(props: EditorProps) {
  const find = useServerFn(findSitePanelProperties);
  const [term, setTerm] = useState("");
  const q = term.trim();
  const read = useQuery({
    queryKey: ["panel-advanced-options", props.brand, q],
    queryFn: () => find({ data: { brand: props.brand, q, ids: [] } }),
    enabled: q.length > 0,
  });
  const options: PropertyOption[] = (read.data ?? []).map((p) => ({
    public_id: p.id,
    public_reference: p.reference,
    tipo: p.type,
    cidade: p.city,
    bairro: p.district,
  }));
  return (
    <div className="mt-3 space-y-2">
      <input
        aria-label="Buscar imóveis para SEO"
        placeholder="Buscar por código ou bairro para editar SEO"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        className={input}
        maxLength={100}
      />
      <SiteGoogleSettings {...props} options={options} />
    </div>
  );
}

function CatalogSettings(props: EditorProps) {
  const types = useQuery({
    queryKey: ["site-panel-catalog-types", props.brand],
    queryFn: async ({ signal }) => {
      const [sales, rentals] = await Promise.all([
        loadFacets({ finalidade: "venda" }, signal, props.brand),
        loadFacets({ finalidade: "aluguel" }, signal, props.brand),
      ]);
      return {
        venda: sales.types.map(({ value }) => value),
        aluguel: rentals.types.map(({ value }) => value),
      };
    },
  });
  return (
    <SearchSettingsEditor {...props} catalogTypes={types.data} typesUnavailable={types.isError} />
  );
}

export function SitePanel({
  brand,
  area,
  draft,
  setDraft,
  changeArea,
  operations,
}: {
  brand: SiteBrand;
  area: PanelArea;
  draft?: BrandDraft;
  setDraft: (value?: BrandDraft) => void;
  changeArea: (area: PanelArea) => void;
  operations?: ReactNode;
}) {
  const load = useServerFn(getSitePanel);
  const publish = useServerFn(publishSitePanel);
  const queryClient = useQueryClient();
  const key = ["site-panel", brand] as const;
  const query = useQuery({ queryKey: key, queryFn: () => load({ data: { brand } }) });
  const [preview, setPreview] = useState(false);
  const [previewVersion, setPreviewVersion] = useState<"draft" | "published">("draft");
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const config = getSiteBrand(brand);
  const host = sitePublicHost(brand);
  const published: Snapshot | undefined = query.data;
  const values = draft?.settings ?? published?.settings;
  const dirty = Boolean(
    draft && published && JSON.stringify(draft.settings) !== JSON.stringify(published.settings),
  );
  const outdated = Boolean(draft && published && draft.revision !== published.revision);
  const setValues: Dispatch<SetStateAction<SiteSettings>> = (change) => {
    if (!values || !published) return;
    setDraft({
      revision: draft?.revision ?? published.revision,
      settings: typeof change === "function" ? change(values) : change,
    });
    setMessage("");
  };
  const verify = () => {
    const parsed = settingsSchema.safeParse(values);
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      const issue = parsed.error.issues[0];
      const fieldLabels: Partial<Record<keyof SiteSettings, string>> = {
        email: "E-mail",
        whatsapp: "WhatsApp",
        links: "Links de financiamento",
        banners: "Campanhas e banners",
        featuredMix: "Vagas de venda e aluguel",
        searchTypes: "Tipos de imóvel",
        searchDefaultOrder: "Ordem dos resultados",
        quickSearches: "Atalhos de busca",
        priceSteps: "Faixas de preço",
        googleSiteVerification: "Google Search Console",
        bingSiteVerification: "Bing Webmaster",
        metaPixelId: "Meta Pixel",
        gtmContainerId: "Google Tag Manager",
        analyticsMeasurementId: "Google Analytics",
        seoOverrides: "SEO dos imóveis",
        instagram: "Instagram",
        facebook: "Facebook",
        youtube: "YouTube",
        tiktok: "TikTok",
        linkedin: "LinkedIn",
        socialImageUrl: "Imagem de compartilhamento",
      };
      const label = fieldLabels[field as keyof SiteSettings];
      const detail =
        issue?.code === "custom" ? issue.message : "Confira o formato e os limites dos campos.";
      setMessage(label ? `${label}. ${detail}` : detail);
      return null;
    }
    setMessage("");
    return parsed.data;
  };
  const apply = async () => {
    if (!draft || saving || outdated) return;
    const settings = verify();
    if (!settings) return;
    setSaving(true);
    try {
      const result = await publish({ data: { brand, revision: draft.revision, settings } });
      setConfirm(false);
      if (result.conflict) {
        setConflict(true);
        await query.refetch();
        return;
      }
      queryClient.setQueryData(key, result.snapshot);
      void queryClient.invalidateQueries({ queryKey: ["site-panel-history", brand] });
      setDraft(undefined);
      setConflict(false);
      setMessage(`Configuração da ${config.shortName} publicada.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível publicar.");
      setConfirm(false);
    } finally {
      setSaving(false);
    }
  };
  const summary = published && values ? siteSettingsChangeSummary(published.settings, values) : [];
  return (
    <section aria-label={config.name} className="space-y-5">
      <header
        className={`flex flex-wrap items-center gap-4 rounded-xl border border-l-4 bg-card p-4 ${brand === "morar" ? "border-l-[#9d6233]" : "border-l-[#0c6565]"}`}
      >
        <img
          alt={config.name}
          src={config.logo}
          className="h-10 w-28 object-contain"
          width={112}
          height={40}
        />
        <div className="mr-auto">
          <h2 className="text-lg font-semibold">{config.name}</h2>
          <p className="text-sm text-muted-foreground">{host}</p>
          {published && (
            <p className="text-xs text-muted-foreground">
              {dirty
                ? "Alterações pendentes neste site"
                : `Publicado em ${new Date(published.revision).toLocaleString("pt-BR")}`}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={area === "operacao" ? "secondary" : "outline"}
            size="sm"
            aria-current={area === "operacao" ? "page" : undefined}
            onClick={() => changeArea("operacao")}
          >
            <History size={16} /> Operação e histórico
          </Button>
          <a
            className="inline-flex min-h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium"
            href={`https://${host}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Globe size={16} /> Abrir site <ExternalLink size={14} />
          </a>
        </div>
      </header>
      <nav className="flex flex-wrap gap-2" aria-label={`Áreas do site ${config.shortName}`}>
        {panelAreas.map(([key, label]) => (
          <Button
            type="button"
            key={key}
            variant={key === area ? "default" : "outline"}
            aria-current={key === area ? "page" : undefined}
            onClick={() => changeArea(key)}
          >
            {label}
          </Button>
        ))}
      </nav>
      {query.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Carregando a configuração publicada…
        </p>
      )}
      {query.isError && !values && (
        <div role="alert" className="text-sm">
          Não foi possível carregar a configuração.{" "}
          <button className="underline" onClick={() => void query.refetch()}>
            Tentar de novo
          </button>
        </div>
      )}
      {values && (
        <>
          {area === "exibicao" && (
            <DisplaySettings brand={brand} values={values} setValues={setValues} />
          )}
          {area === "destaques" && (
            <div className="space-y-5">
              <FeaturedEditor brand={brand} values={values} setValues={setValues} />
              {values.featuredMode === "recentes" && (
                <FeaturedMixEditor values={values} setValues={setValues} />
              )}
            </div>
          )}
          {area === "busca" && (
            <CatalogSettings
              key={`${published?.revision}:${resetCount}`}
              brand={brand}
              values={values}
              setValues={setValues}
            />
          )}
          {area === "operacao" && operations}
          {(conflict || outdated) && (
            <p
              role="alert"
              className="rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950"
            >
              Outra pessoa publicou uma versão mais recente. Descarte seu rascunho para carregar a
              versão do site antes de editar de novo.
            </p>
          )}
          {message && (
            <p className="text-sm" role="status">
              {message}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (verify()) {
                  setPreviewVersion(dirty ? "draft" : "published");
                  setPreview(true);
                }
              }}
            >
              <Eye size={16} /> Pré-visualizar
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={!draft || saving}
              onClick={() => {
                setDraft(undefined);
                setResetCount((count) => count + 1);
                setConflict(false);
                setMessage("");
                void query.refetch();
              }}
            >
              <RotateCcw size={16} /> Descartar alterações
            </Button>
            <Button
              type="button"
              disabled={!dirty || outdated || conflict || saving}
              onClick={() => {
                if (verify()) setConfirm(true);
              }}
            >
              {saving && <Loader2 className="animate-spin" size={16} />} Publicar alterações
            </Button>
          </div>
          <Dialog open={preview} onOpenChange={setPreview}>
            <DialogContent className="max-h-[92vh] w-[96vw] max-w-[1440px] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Prévia do site {config.shortName}</DialogTitle>
                <DialogDescription>
                  Use os controles para conferir as páginas antes de publicar.
                </DialogDescription>
              </DialogHeader>
              {dirty && published && (
                <div role="group" aria-label="Versão da prévia" className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={previewVersion === "draft" ? "secondary" : "outline"}
                    aria-pressed={previewVersion === "draft"}
                    onClick={() => setPreviewVersion("draft")}
                  >
                    Rascunho
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={previewVersion === "published" ? "secondary" : "outline"}
                    aria-pressed={previewVersion === "published"}
                    onClick={() => setPreviewVersion("published")}
                  >
                    Publicado
                  </Button>
                </div>
              )}
              {preview && (
                <SitePanelPreview
                  brand={brand}
                  settings={
                    previewVersion === "published" ? (published?.settings ?? values) : values
                  }
                />
              )}
            </DialogContent>
          </Dialog>
          <Dialog open={confirm} onOpenChange={setConfirm}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Publicar em {config.name}</DialogTitle>
                <DialogDescription>{host}</DialogDescription>
              </DialogHeader>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {(summary.length ? summary : ["Configurações do site atualizadas"]).map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setConfirm(false)}
                >
                  Voltar
                </Button>
                <Button type="button" disabled={saving} onClick={() => void apply()}>
                  {saving ? "Publicando…" : "Publicar agora"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </section>
  );
}
