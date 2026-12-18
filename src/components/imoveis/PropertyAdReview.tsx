import { useState, type ReactNode } from "react";
import { AlertCircle, Check, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { plainText } from "@/lib/cordial-site/presentation";
import { hasInternalSiteNotes, IMOBI_DESCRICAO_MAX } from "@/lib/imobibrasil/serializers";
import {
  AD_IMPACT_MAX,
  adAmenities,
  adDifferentials,
  adFactsInput,
  adRooms,
  adSections,
  emptyAdExtras,
  publicAdFacts,
  remainingItem,
  splitHighlights,
  type AdExtras,
} from "@/lib/imoveis/registration-ad";
import type { PropertyWriteInput } from "@/types/property";
import type { useRegistrationAd } from "@/hooks/useRegistrationAd";
import { PROVIDER_LABEL } from "./PublishTargetSelector";

const sources = {
  standard: "Modelo padrão",
  sol: "Abertura redigida pela IA",
  manual: "Edição manual",
};

/** Copia a legenda com emojis e linhas em branco, pronta para as redes sociais. */
export function CopyCaptionButton({ text, label = "Copiar legenda" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={`${button} inline-flex items-center gap-1.5`}
      disabled={!text}
      onClick={() => {
        void navigator.clipboard
          .writeText(text)
          .then(() => {
            setCopied(true);
            toast.success("Legenda copiada.");
            window.setTimeout(() => setCopied(false), 2000);
          })
          .catch(() => toast.error("Não foi possível copiar. Selecione o texto e copie manualmente."));
      }}
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {label}
    </button>
  );
}
const button = "glass-panel rounded-full px-3 py-2 text-xs font-semibold disabled:opacity-50";
const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

const sectionCls = "space-y-3 rounded-2xl border border-foreground/10 bg-white/50 p-3 sm:p-4";
const fieldCls = "w-full rounded-xl border border-foreground/15 bg-white/70 px-3 py-2 text-sm";
const legendCls = "text-[11px] font-semibold uppercase tracking-wide text-foreground/60";

function AdSection({
  number,
  title,
  origin,
  highlighted,
  children,
}: {
  number: number;
  title: string;
  origin: "voce" | "sistema" | "misto";
  highlighted?: boolean;
  children: ReactNode;
}) {
  const originLabel = {
    voce: "Você preenche",
    sistema: "Preenchido pelo sistema",
    misto: "Sistema + você",
  }[origin];
  return (
    <section
      aria-labelledby={`ad-field-${number}`}
      className={`${sectionCls} ${highlighted ? "border-primary/40 bg-primary/5" : ""}`}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <h3 id={`ad-field-${number}`} className="min-w-0 text-sm font-bold">
          <span className="mr-2 inline-grid size-6 place-items-center rounded-full bg-primary text-xs text-primary-foreground">
            {number}
          </span>
          {title}
        </h3>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            origin === "sistema" ? "bg-foreground/[0.06] text-foreground/60" : "bg-primary/10 text-primary"
          }`}
        >
          {originLabel}
        </span>
      </div>
      {children}
    </section>
  );
}

function AmenityChecks({
  options,
  value,
  onChange,
  legend,
}: {
  options: Record<string, string>;
  value: AdExtras;
  onChange: (value: AdExtras) => void;
  legend: string;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className={legendCls}>{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {Object.entries(options).map(([key, label]) => {
          const id = key as keyof typeof adAmenities;
          const checked = value.amenities.includes(id);
          return (
            <label key={id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={checked}
                onChange={() =>
                  onChange({
                    ...value,
                    amenities: checked
                      ? value.amenities.filter((a) => a !== id)
                      : [...value.amenities, id],
                  })
                }
              />
              {label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function Summary({
  rows,
  empty,
  action,
  onEdit,
}: {
  rows: string[];
  empty: string;
  action: string;
  onEdit: () => void;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-xl bg-foreground/[0.04] px-3 py-2 text-sm">
      <p className="min-w-0 break-words text-foreground/75">
        {rows.length ? rows.join(" · ") : empty}
      </p>
      <button
        type="button"
        onClick={onEdit}
        className="shrink-0 text-xs font-semibold text-primary hover:underline"
      >
        {action}
      </button>
    </div>
  );
}

/** Campos do texto do anúncio, numerados na ordem em que aparecem na descrição. */
export function PropertyAdTextStep({
  values,
  extras,
  onExtrasChange,
  onHighlightsChange,
  goToStep,
}: {
  values: PropertyWriteInput;
  extras: AdExtras;
  onExtrasChange: (value: AdExtras) => void;
  onHighlightsChange: (text: string) => void;
  goToStep: (step: number) => void;
}) {
  const facts = publicAdFacts(adFactsInput(values), emptyAdExtras);
  const { characteristics } = adSections(facts);
  const place = [facts.local.bairro, [facts.local.cidade, facts.local.uf].filter(Boolean).join("/")]
    .filter(Boolean)
    .join(" – ");
  const conditions = [
    facts.semiMobiliado ? "Semi mobiliado" : facts.mobiliado ? "Mobiliado" : "",
    facts.financiavel ? "Financiável" : "",
    facts.permuta ? "Aceita permuta" : "",
  ].filter(Boolean);
  const highlights = values.pontosFortes ?? "";
  const stays = splitHighlights(highlights).remaining;

  function moveStays() {
    const typed = splitHighlights(highlights);
    onHighlightsChange(typed.differentials.join("\n"));
    onExtrasChange({
      ...extras,
      remaining: [extras.remaining.trim(), ...typed.remaining.map(remainingItem)]
        .filter(Boolean)
        .join("\n")
        .slice(0, 1500),
    });
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-foreground/65">
        Os campos abaixo seguem a ordem do texto do anúncio. Emojis, títulos dos blocos, contato,
        valor e aviso são colocados pelo sistema.
      </p>
      <AdSection number={1} title="Sugestão de frase de impacto / destaque" origin="voce">
        <input
          aria-labelledby="ad-field-1"
          value={extras.impact}
          maxLength={AD_IMPACT_MAX}
          onChange={(e) => onExtrasChange({ ...extras, impact: e.target.value })}
          placeholder="Ex.: Casa nova, pronta para morar, pertinho do centro"
          className={fieldCls}
        />
        <p className="text-[11px] font-semibold text-foreground/50">
          Opcional. A IA desenvolve a sua ideia na frase de abertura e no parágrafo, sem inventar
          dados. {extras.impact.length}/{AD_IMPACT_MAX}
        </p>
      </AdSection>

      <AdSection number={2} title="Localização" origin="sistema">
        <Summary
          rows={place ? [`📍 ${place}`] : []}
          empty="Bairro e cidade ainda não informados."
          action="Editar em Localização"
          onEdit={() => goToStep(1)}
        />
      </AdSection>

      <AdSection number={3} title="Características e cômodos" origin="misto">
        <Summary
          rows={characteristics}
          empty="Dormitórios, banheiros, vagas e áreas ainda não informados."
          action="Editar em Características"
          onEdit={() => goToStep(2)}
        />
        <AmenityChecks
          legend="Marque os cômodos do imóvel"
          options={adRooms}
          value={extras}
          onChange={onExtrasChange}
        />
      </AdSection>

      <AdSection number={4} title="Diferenciais e pontos fortes" origin="misto">
        <Summary
          rows={conditions}
          empty="Mobília, financiamento e permuta não marcados."
          action="Editar mobília"
          onEdit={() => goToStep(2)}
        />
        <button
          type="button"
          onClick={() => goToStep(3)}
          className="text-xs font-semibold text-primary hover:underline"
        >
          Editar financiamento e permuta
        </button>
        <AmenityChecks
          legend="Marque os diferenciais"
          options={adDifferentials}
          value={extras}
          onChange={onExtrasChange}
        />
        <label className="block space-y-1">
          <span className={legendCls}>Pontos fortes (publicado no site)</span>
          <textarea
            value={highlights}
            onChange={(e) => onHighlightsChange(e.target.value)}
            rows={3}
            placeholder="Um por linha. Ex.: Amplo quintal / Próximo a escolas e mercado / Sol da manhã"
            className={fieldCls}
          />
        </label>
        <p className="text-[11px] font-semibold text-foreground/45">
          Comissão, corretor que agenciou, averbação e local das chaves vão em Informações internas.
        </p>
        {hasInternalSiteNotes(highlights) ? (
          <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-700">
            Este texto parece controle interno. Ele não será publicado no site — mova para
            Informações internas.
          </p>
        ) : null}
        {stays.length > 0 && (
          <div
            role="status"
            className="grid gap-2 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-900 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
          >
            <p className="min-w-0 break-words">
              Parece item que permanece no imóvel: <strong>{stays.join(" · ")}</strong>. O lugar
              dele é o campo 5.
            </p>
            <button type="button" onClick={moveStays} className={button}>
              Mover para Itens que permanecem
            </button>
          </div>
        )}
      </AdSection>

      <AdSection number={5} title="Itens que permanecem no imóvel" origin="voce" highlighted>
        <textarea
          aria-labelledby="ad-field-5"
          rows={3}
          maxLength={1500}
          value={extras.remaining}
          className={fieldCls}
          placeholder="Um item por linha. Ex.: Móveis planejados / Ar-condicionado / Cortinas"
          onChange={(event) => onExtrasChange({ ...extras, remaining: event.target.value })}
        />
        <p className="text-[11px] font-semibold text-foreground/50">
          Aparecem no bloco “🛋️ Permanecem no imóvel”. Deixe vazio se nada ficar.
        </p>
      </AdSection>
    </div>
  );
}

export function PropertyAdReview({
  ad,
  goToStep,
  pending,
}: {
  ad: ReturnType<typeof useRegistrationAd>;
  goToStep: (step: number) => void;
  pending: boolean;
}) {
  const [pane, setPane] = useState<"editor" | "preview">("editor");
  const approval = ad.draftState?.approval;
  const preview = ad.preview ?? ad.seenPreview;
  const isOver = ad.preview?.channels.some(({ imobi }) => imobi && !imobi.fits);
  const emptyChannel = ad.preview?.channels.some(({ description }) => !description);

  return (
    <section className="min-w-0 space-y-4" aria-labelledby="ad-review-title">
      <h2 id="ad-review-title" className="text-base font-bold">
        Revisar anúncio
      </h2>
      {approval && (
        <div className="rounded-xl bg-primary/5 px-3 py-2 text-xs">
          <p className="font-semibold">
            Texto aprovado em {dateTime.format(new Date(approval.at))}
          </p>
          {approval.targets.length ? (
            <ul className="mt-1 space-y-1">
              {approval.targets.map((target) => {
                const result = approval.sends.find((s) => s.brand === target);
                return (
                  <li key={target}>
                    <strong>{PROVIDER_LABEL[target]}</strong> ·{" "}
                    {result?.accepted
                      ? "Envio aceito"
                      : result
                        ? "Envio pendente"
                        : "Aguardando envio"}
                    {result?.siteState === "published" ? " · Ativo na base do site" : ""}
                    {result?.message && result.siteState !== "published"
                      ? ` · ${result.message}`
                      : ""}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      )}
      {(ad.changed.length > 0 || ad.approvalChanged) && (
        <div
          className="flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900"
          role="status"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <div>
            {ad.changed.length > 0 ? (
              <>
                <p className="font-semibold">Dados alterados desde a revisão</p>
                <p>{ad.changed.join(" · ")}</p>
              </>
            ) : (
              <p className="font-semibold">A descrição ou o canal mudou desde a aprovação.</p>
            )}
            <p>Confira o texto e a prévia antes de aprovar novamente.</p>
          </div>
        </div>
      )}
      {ad.warnings.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Campos que podem ser completados">
          {ad.warnings.map((warning) => (
            <li key={warning.message}>
              <button
                type="button"
                onClick={() => goToStep(warning.step)}
                disabled={pending}
                className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-left text-xs font-semibold text-amber-900 hover:underline"
              >
                {warning.message} <span aria-hidden="true">↗</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2 lg:hidden" aria-label="Área de revisão">
        <button
          type="button"
          aria-pressed={pane === "editor"}
          onClick={() => setPane("editor")}
          className={button}
        >
          Editor
        </button>
        <button
          type="button"
          aria-pressed={pane === "preview"}
          onClick={() => setPane("preview")}
          className={button}
        >
          Prévia
        </button>
      </div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <div className={`${pane === "editor" ? "block" : "hidden"} min-w-0 space-y-2 lg:block`}>
          <label htmlFor="public-ad-body" className="block text-sm font-semibold">
            Descrição pública
          </label>
          <p className="text-xs text-foreground/65">
            {sources[ad.text.source]} · Contato, valor e aviso que faltarem entram sozinhos na
            prévia, sem repetir o que o texto já traz.
          </p>
          {ad.protectedExisting && (
            <p className="rounded-xl bg-primary/5 px-3 py-2 text-xs" role="status">
              Este imóvel já tinha uma descrição escrita ou editada à mão. Ela foi mantida no
              editor{ad.replacesExisting ? "; aprovar o texto atual vai substituí-la." : "."}
            </p>
          )}
          {ad.brandMismatch && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status">
              O texto cita uma das imobiliárias, mas o imóvel vai para os dois sites. Confira se o
              nome deve aparecer.
            </p>
          )}
          <textarea
            id="public-ad-body"
            value={ad.text.body}
            onChange={(e) => ad.setBody(e.target.value)}
            disabled={pending}
            maxLength={12000}
            rows={14}
            className="min-h-40 w-full rounded-xl border border-foreground/20 bg-white/80 p-3 text-sm leading-relaxed"
          />
          <button
            type="button"
            className={button}
            onClick={() => void ad.regenerate()}
            disabled={pending || ad.regenerating}
          >
            {ad.regenerating ? "Gerando alternativa…" : "Gerar nova versão"}
          </button>
          {ad.aiStatus === "pending_model" && (
            <p className="text-xs text-foreground/65">
              A redação pela IA aguarda configuração. O modelo padrão está disponível.
            </p>
          )}
          {ad.aiStatus === "pending" && (
            <p className="text-xs text-foreground/65">
              A IA está redigindo a frase de impacto e o parágrafo. O texto abaixo é o modelo
              padrão e será trocado quando ela terminar, se você não editar antes.
            </p>
          )}
          {(ad.aiStatus === "unavailable" || ad.aiStatus === "limit") && (
            <p className="text-xs text-foreground/65">
              {ad.aiStatus === "limit"
                ? "Limite de geração atingido."
                : "Redação pela IA indisponível agora."}{" "}
              O modelo padrão está disponível.
            </p>
          )}
          {ad.currentAlternative && (
            <div className="space-y-2 rounded-xl border border-primary/20 p-3">
              <p className="text-sm font-semibold">
                Nova versão · {sources[ad.currentAlternative.source]}
              </p>
              <p className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-sm">
                {ad.currentAlternative.body}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={button}
                  onClick={ad.useAlternative}
                  disabled={pending}
                >
                  Usar esta versão
                </button>
                <button type="button" className={button} onClick={ad.dismissAlternative}>
                  Manter meu texto
                </button>
              </div>
            </div>
          )}
        </div>
        <div
          className={`${pane === "preview" ? "block" : "hidden"} min-w-0 space-y-2 lg:block`}
          aria-busy={!ad.preview && !ad.previewFailed}
        >
          <h3 className="text-sm font-semibold">Prévia por destino</h3>
          {ad.previewFailed ? (
            <div role="alert" className="text-xs">
              Não foi possível conferir a prévia. O rascunho pode ser salvo.
              <button type="button" className={button} onClick={ad.retryPreview}>
                Atualizar prévia
              </button>
            </div>
          ) : !ad.preview ? (
            <p className="flex items-center gap-1.5 text-xs text-foreground/65">
              <Loader2 className="size-3 animate-spin" /> Conferindo a prévia…
            </p>
          ) : null}
          {preview && !preview.channels.length && (
            <p className="text-xs text-foreground/65">
              Sem destino selecionado. O imóvel fica no catálogo.
            </p>
          )}
          {preview?.channels.map(({ brand, description, imobi }) => (
            <details
              key={brand}
              open
              className={`min-w-0 rounded-xl border p-3 ${brand === "cordial" ? "border-sky-200" : "border-emerald-200"}`}
            >
              <summary className="cursor-pointer text-sm font-semibold">
                {PROVIDER_LABEL[brand]}
              </summary>
              <div className="mt-2 space-y-2">
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                  {imobi ? plainText(imobi.description) : description}
                </p>
                <CopyCaptionButton
                  text={imobi ? plainText(imobi.description) : description}
                  label={`Copiar legenda ${PROVIDER_LABEL[brand]}`}
                />
                {imobi && (
                  <div className="space-y-1 border-t border-foreground/10 pt-2 text-xs">
                    <p>
                      Descrição · {imobi.bytes}/{IMOBI_DESCRICAO_MAX} bytes após serialização
                    </p>
                    <p>
                      Pontos fortes · {imobi.highlightsBytes}/{IMOBI_DESCRICAO_MAX} bytes
                    </p>
                    {imobi.highlights && (
                      <p className="whitespace-pre-wrap break-words">
                        {plainText(imobi.highlights)}
                      </p>
                    )}
                    {imobi.highlightsBytes > IMOBI_DESCRICAO_MAX && (
                      <button className={button} type="button" onClick={() => goToStep(4)}>
                        Ajustar pontos fortes
                      </button>
                    )}
                  </div>
                )}
              </div>
            </details>
          ))}
        </div>
      </div>
      {isOver && (
        <p role="alert" className="rounded-xl bg-amber-50 p-2 text-xs text-amber-900">
          O texto acima excede o limite da ImobiBrasil. Encurte a descrição ou os pontos fortes até
          o contador caber. O envio fica pendente até o ajuste.
        </p>
      )}
      {emptyChannel && (
        <p role="alert" className="text-sm text-amber-900">
          A descrição ficou vazia ao ocultar a rua. Ajuste o texto público.
        </p>
      )}
    </section>
  );
}
