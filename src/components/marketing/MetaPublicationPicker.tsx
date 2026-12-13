import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUpRight, ImageIcon, Search, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { metaDraftPublications } from "@/lib/ads/publishing-assets.functions";
import type { MetaAdDraftInput } from "@/lib/ads/drafts.model";
import type { MetaPublication } from "@/lib/ads/publishing-assets.server";
import { useSession } from "@/lib/auth-mock";
import type { MetaAssetScope } from "./MetaTargetingFields";

export function MetaPublicationPicker({
  scope,
  canInstagram,
  selected,
  onSelect,
  onPreview,
}: {
  scope?: MetaAssetScope;
  canInstagram: boolean;
  selected?: MetaAdDraftInput["publication"];
  onPreview?: (post?: MetaPublication) => void;
  onSelect: (publication: MetaAdDraftInput["publication"]) => void;
}) {
  const session = useSession();
  const [source, setSource] = useState<"facebook" | "instagram">(selected?.platform ?? "facebook");
  const [link, setLink] = useState("");
  const [browse, setBrowse] = useState(false);
  const [pagination, setPagination] = useState<{ page: number; after?: string }>({ page: 1 });
  const [preview, setPreview] = useState<MetaPublication | null>(null);
  const load = useServerFn(metaDraftPublications);
  const query = useQuery({
    queryKey: ["marketing", "draft-publications", session?.id, scope, source, pagination],
    enabled: Boolean(scope && browse),
    retry: false,
    queryFn: () => load({ data: { ...scope!, source, ...pagination } }),
  });
  const find = useMutation({
    mutationFn: () => load({ data: { ...scope!, source, link: link.trim() } }),
  });
  const entries = find.isSuccess ? find.data.entries : (query.data?.entries ?? []);
  function select(post: MetaPublication) {
    setPreview(post);
    onPreview?.(post);
    onSelect({ platform: source, id: post.id });
  }
  return (
    <div
      className="space-y-3 rounded-xl border bg-card/80 p-4"
      data-field="publication"
      tabIndex={-1}
    >
      <div className="flex flex-wrap items-center gap-2" aria-label="Origem da publicação">
        {(["facebook", "instagram"] as const).map((platform) => (
          <Button
            key={platform}
            type="button"
            size="sm"
            variant={source === platform ? "secondary" : "outline"}
            aria-pressed={source === platform}
            disabled={find.isPending || (platform === "instagram" && !canInstagram)}
            onClick={() => {
              setSource(platform);
              setLink("");
              setPagination({ page: 1 });
              setPreview(null);
              onPreview?.();
              setBrowse(false);
              find.reset();
              onSelect(undefined);
            }}
          >
            {platform === "instagram" ? "Instagram vinculado" : "Página do Facebook"}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid min-w-44 flex-1 gap-1 text-sm">
          Link da publicação
          <input
            type="url"
            maxLength={800}
            value={link}
            onChange={(event) => setLink(event.target.value)}
            className="min-h-11 rounded-lg border bg-background px-3"
            placeholder="https://…"
          />
        </label>
        <Button
          type="button"
          variant="outline"
          disabled={!scope || !link.trim() || find.isPending}
          onClick={() => find.mutate()}
        >
          <Search size={15} /> Buscar link
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!scope || find.isPending}
          onClick={() => {
            find.reset();
            setPagination({ page: 1 });
            setBrowse(true);
          }}
        >
          Ver publicações
        </Button>
      </div>
      {(query.isFetching || find.isPending) && (
        <p role="status" className="text-sm">
          Consultando publicações na Meta…
        </p>
      )}
      {(query.isError || find.isError) && (
        <p role="alert" className="text-sm">
          A Meta não liberou a leitura. Confira a Página, o link e as permissões da conexão.
        </p>
      )}
      {(find.isSuccess || (browse && query.isSuccess)) && !entries.length && (
        <p className="text-sm text-muted-foreground">
          Nenhuma publicação encontrada entre as publicações recentes da conta vinculada.
        </p>
      )}
      {entries.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {entries.map((post) => (
            <li key={post.id}>
              <button
                type="button"
                className="flex min-h-16 w-full items-center gap-2 rounded-lg border p-2 text-left text-sm aria-pressed:border-primary aria-pressed:bg-primary/10"
                onClick={() => select(post)}
                aria-pressed={selected?.id === post.id && selected.platform === source}
              >
                <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-muted">
                  {post.poster ? (
                    <img
                      src={post.poster}
                      alt=""
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  ) : post.kind === "video" ? (
                    <Video size={17} aria-hidden="true" />
                  ) : (
                    <ImageIcon size={17} aria-hidden="true" />
                  )}
                </span>
                <span className="line-clamp-2">
                  {post.caption || (post.kind === "video" ? "Vídeo" : "Publicação")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!find.isSuccess && query.data?.next && (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            setPagination({ page: pagination.page + 1, after: query.data?.next ?? undefined })
          }
        >
          Mais publicações
        </Button>
      )}
      {selected && (
        <section className="space-y-2 border-t pt-3" aria-label="Publicação escolhida">
          <p className="text-sm font-medium">Publicação selecionada</p>
          {preview?.caption && (
            <p className="whitespace-pre-wrap break-words text-sm">{preview.caption}</p>
          )}
          {preview?.media.length ? (
            <div className="flex gap-2 overflow-x-auto">
              {preview.media.map((media, index) =>
                media.type === "video" ? (
                  <video
                    key={index}
                    src={media.url}
                    poster={preview.poster ?? undefined}
                    className="h-36 w-auto rounded-lg"
                    controls
                    preload="none"
                    playsInline
                    aria-label="Prévia de vídeo da publicação"
                  />
                ) : (
                  <img
                    key={index}
                    src={media.url}
                    alt={`Mídia ${index + 1} da publicação`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-36 w-auto rounded-lg object-contain"
                  />
                ),
              )}
            </div>
          ) : (
            preview?.poster && (
              <img
                src={preview.poster}
                referrerPolicy="no-referrer"
                alt="Prévia da publicação"
                className="max-h-48 rounded-lg"
              />
            )
          )}
          {preview?.permalink && (
            <a
              className="inline-flex items-center gap-1 text-sm text-primary underline"
              href={preview.permalink}
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir publicação original <ArrowUpRight size={14} />
            </a>
          )}
        </section>
      )}
    </div>
  );
}
