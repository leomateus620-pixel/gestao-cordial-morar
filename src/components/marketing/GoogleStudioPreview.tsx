import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useSession } from "@/lib/auth-mock";
import { googleDraftImages, googleDraftImageUrls } from "@/lib/ads/google-drafts.functions";
import {
  googleCampaignFormats,
  type GoogleDraftInput,
  type GoogleDraftScope,
} from "@/lib/ads/google-drafts.model";
import { googleEstimate } from "@/lib/marketing/studio-model";
import { BudgetSummary, StudioImage, StudioPreview } from "./StudioPreview";

export function GoogleStudioPreview({
  draft,
  scope,
  draftId,
  focus,
  onSelect,
  connected,
}: {
  draft: GoogleDraftInput;
  scope?: GoogleDraftScope;
  draftId?: string;
  focus: string;
  onSelect: (index: string) => void;
  connected: boolean;
}) {
  const session = useSession();
  const all = draft.groups.flatMap((group, i) =>
    group.creatives.map((ad, j) => ({
      ad,
      id: i + "." + j,
      label: (group.name || "Grupo " + (i + 1)) + " · Anúncio " + (j + 1),
    })),
  );
  const chosen = all.find((item) => item.id === focus) ?? all[0];
  const ad = chosen.ad;
  const search = draft.format === "search";
  const image = !search ? (ad.media.find((m) => m.role === "landscape") ?? ad.media[0]) : undefined;
  const list = useServerFn(googleDraftImages);
  const sign = useServerFn(googleDraftImageUrls);
  const uploads = image?.ref.startsWith("upload:") ? [image.ref] : [];
  const signed = useQuery({
    queryKey: ["marketing", "google-draft-media", session?.id, session?.perfil, draftId, uploads],
    enabled: Boolean(draftId && uploads.length),
    queryFn: () => sign({ data: { draftId: draftId!, refs: uploads } }),
    staleTime: 600000,
    retry: false,
  });
  const assets = useQuery({
    queryKey: ["marketing", "google-draft-library", session?.id, session?.perfil, scope],
    enabled: Boolean(scope && connected && image?.ref.startsWith("asset:")),
    queryFn: () => list({ data: scope! }),
    staleTime: 300000,
    retry: false,
  });
  const url =
    signed.data?.find((i) => i.ref === image?.ref)?.url ??
    assets.data?.find((i) => "asset:" + i.id === image?.ref)?.url;
  const title = ad.headlines
    .filter(Boolean)
    .slice(0, search ? 3 : 1)
    .join(" | ");
  return (
    <StudioPreview>
      <div className="studio-preview-head">
        <strong>Prévia aproximada</strong>
        <span>Google Ads</span>
      </div>
      {all.length > 1 && (
        <select
          aria-label="Anúncio da prévia"
          className="studio-input"
          value={chosen.id}
          onChange={(e) => onSelect(e.target.value)}
        >
          {all.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      )}
      <article className="studio-google-preview" data-format={draft.format}>
        {!search && (
          <div className="studio-post-image">
            <StudioImage
              url={url}
              alt="Imagem do anúncio"
              empty={image ? image.label : undefined}
            />
          </div>
        )}
        <div>
          <small>
            Patrocinado ·{" "}
            {draft.businessName ||
              (scope?.agency === "cordial" ? "Cordial" : scope ? "Morar" : "Google Ads")}
          </small>
          {ad.finalUrl && <span>{ad.finalUrl}</span>}
          <strong>{(!search && ad.longHeadline) || title || "Título do anúncio"}</strong>
          <p>
            {ad.descriptions
              .filter(Boolean)
              .slice(0, search ? 2 : 1)
              .join(" ") || "Descrição do anúncio"}
          </p>
        </div>
      </article>
      <BudgetSummary estimate={googleEstimate(draft)} />
      <dl className="studio-recap">
        <div>
          <dt>Formato</dt>
          <dd>{googleCampaignFormats[draft.format]}</dd>
        </div>
        <div>
          <dt>Público</dt>
          <dd>{draft.regions.map((v) => v.name).join(", ") || "Brasil"}</dd>
        </div>
        {draft.startDate && (
          <div>
            <dt>Período</dt>
            <dd>
              {draft.startDate.split("-").reverse().join("/")}{" "}
              {draft.endDate ? "até " + draft.endDate.split("-").reverse().join("/") : "· contínuo"}
            </dd>
          </div>
        )}
      </dl>
    </StudioPreview>
  );
}
