import { useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { plainText } from "@/lib/cordial-site/presentation";
import { IMOBI_DESCRICAO_MAX } from "@/lib/imobibrasil/serializers";
import { adAmenities, type AdExtras } from "@/lib/imoveis/registration-ad";
import type { useRegistrationAd } from "@/hooks/useRegistrationAd";
import { PROVIDER_LABEL } from "./PublishTargetSelector";

const sources = { standard: "Modelo padrão", sol: "GPT-6.2 Sol", manual: "Edição manual" };
const button = "glass-panel rounded-full px-3 py-2 text-xs font-semibold disabled:opacity-50";
const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export function PropertyAdExtras({
  value,
  onChange,
}: {
  value: AdExtras;
  onChange: (value: AdExtras) => void;
}) {
  return (
    <>
      <fieldset className="space-y-2">
        <legend className="text-[11px] font-semibold uppercase tracking-wide text-foreground/60">
          Comodidades para divulgação
        </legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(adAmenities).map(([key, label]) => {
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
      <label className="block space-y-1">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-foreground/60">
          Itens que permanecem no imóvel
        </span>
        <textarea
          rows={2}
          maxLength={1500}
          value={value.remaining}
          className="w-full rounded-xl border border-foreground/15 bg-white/70 px-3 py-2 text-sm"
          placeholder="Um item por linha, quando for para divulgação"
          onChange={(event) => onChange({ ...value, remaining: event.target.value })}
        />
      </label>
    </>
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
            {sources[ad.text.source]} · Convite, valor e aviso aparecem na prévia.
          </p>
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
              Sol aguarda configuração no gateway. O modelo padrão está disponível.
            </p>
          )}
          {ad.aiStatus === "pending" && (
            <p className="text-xs text-foreground/65">
              Sugestão do Sol em andamento. Você já pode revisar o modelo padrão.
            </p>
          )}
          {(ad.aiStatus === "unavailable" || ad.aiStatus === "limit") && (
            <p className="text-xs text-foreground/65">
              {ad.aiStatus === "limit"
                ? "Limite de geração atingido."
                : "Sugestão do Sol indisponível."}{" "}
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
