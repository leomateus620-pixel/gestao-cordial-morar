import { useState } from "react";
import { Building2, Image as ImageIcon } from "lucide-react";
import type { MetaAdCreationAssets } from "@/lib/ads/drafts.functions";
import {
  metaDestinations,
  metaPlacementLabels,
  type MetaAdDraftInput,
} from "@/lib/ads/drafts.model";
import type { MetaPublication } from "@/lib/ads/publishing-assets.server";
import { estimateBudget, placementsFor } from "@/lib/marketing/studio-model";
import { StudioImage, StudioPreview, BudgetSummary } from "./StudioPreview";

export function MetaStudioPreview({
  payload: p,
  assets,
  url,
  brand,
  zone,
  step,
  post,
}: {
  payload: MetaAdDraftInput;
  assets?: MetaAdCreationAssets;
  url?: string | null;
  brand?: string | null;
  zone: string;
  step: number;
  post?: MetaPublication;
}) {
  const [shape, selectShape] = useState("Feed");
  const placements = placementsFor(p);
  const frames = [
    ...new Set(
      placements.map((id) =>
        id.endsWith("story") ? "Stories" : id.endsWith("reels") ? "Reels" : "Feed",
      ),
    ),
  ];
  const frame = frames.find((item) => item === shape) ?? frames[0];
  const existing = p.destination === "post_engagement";
  const title = existing ? null : p.creative?.title;
  const message = existing ? post?.caption : p.creative?.message;
  const action =
    p.destination === "whatsapp"
      ? "Enviar mensagem"
      : p.destination === "instagram_profile"
        ? "Ver perfil"
        : p.creative?.callToAction === "CONTACT_US"
          ? "Fale conosco"
          : "Saiba mais";
  const page =
    assets?.page.name ||
    (brand === "cordial" ? "Cordial" : brand === "morar" ? "Morar" : undefined);
  const estimate = estimateBudget(p.budget, zone);
  return (
    <StudioPreview>
      <div className="studio-preview-head">
        <strong>Prévia aproximada</strong>
        {frames.length > 1 ? (
          <select
            className="studio-frame-select"
            aria-label="Enquadramento"
            value={frame}
            onChange={(e) => selectShape(e.target.value)}
          >
            {frames.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ) : (
          <span>{frame}</span>
        )}
      </div>
      <article className="studio-meta-preview" data-format={frame}>
        <header>
          <Building2 size={18} />
          <div>
            <strong>{page ?? "Página a definir"}</strong>
            <small>Patrocinado</small>
          </div>
        </header>
        {message &&
          (message.length > 170 ? (
            <details className="studio-preview-copy">
              <summary>
                {message.slice(0, 170)}… <span>Ver texto</span>
              </summary>
              <p>{message}</p>
            </details>
          ) : (
            <p>{message}</p>
          ))}
        <div className="studio-post-image">
          <StudioImage
            url={existing ? post?.poster : url}
            alt="Criativo do anúncio"
            empty={
              existing ? (
                p.publication ? (
                  "Publicação " + p.publication.id
                ) : (
                  "Escolha uma publicação"
                )
              ) : p.creative?.imageHash ? (
                "Prévia indisponível"
              ) : (
                <span>Imagem do anúncio</span>
              )
            }
          />
        </div>
        {!existing && (
          <footer>
            <strong>{title || "Título do anúncio"}</strong>
            <span>{action}</span>
          </footer>
        )}
      </article>
      {(step >= 2 || estimate) && <BudgetSummary estimate={estimate} />}
      {step < 3 && (
        <dl className="studio-recap">
          <div>
            <dt>Objetivo</dt>
            <dd>{metaDestinations[p.destination ?? "website"].label}</dd>
          </div>
          <div>
            <dt>Público</dt>
            <dd>
              {p.regions
                ? p.regions.map((r) => r.name).join(", ") || "Região a definir"
                : "Brasil inteiro"}
            </dd>
          </div>
          {p.websiteUrl && ["website", "lead_form"].includes(p.destination ?? "website") && (
            <div>
              <dt>Destino</dt>
              <dd>{p.websiteUrl}</dd>
            </div>
          )}
          <div>
            <dt>Posições</dt>
            <dd>{placements.map((k) => metaPlacementLabels[k]).join(", ") || "A definir"}</dd>
          </div>
        </dl>
      )}
      {step === 3 && !url && !existing && !p.creative?.imageHash && (
        <p>
          <ImageIcon size={16} /> A imagem selecionada aparece aqui.
        </p>
      )}
    </StudioPreview>
  );
}
