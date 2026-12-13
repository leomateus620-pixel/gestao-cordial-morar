import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Film, Globe2, LayoutGrid, MapPin, Search, Smartphone, X } from "lucide-react";
import { StudioCard, StudioChoice } from "./CampaignStudio";
import { Button } from "@/components/ui/button";
import type { MetaAdDraftInput } from "@/lib/ads/drafts.model";
import { availableMetaPlacements, metaPlacementLabels } from "@/lib/ads/drafts.model";
import { findMetaDraftRegions } from "@/lib/ads/publishing-assets.functions";

export type MetaAssetScope = { connectionId: string; imobiliaria: "cordial" | "morar" };

export function MetaTargetingFields({
  scope,
  payload,
  canInstagram,
  onChange,
}: {
  scope?: MetaAssetScope;
  payload: MetaAdDraftInput;
  canInstagram: boolean;
  onChange: (patch: Partial<MetaAdDraftInput>) => void;
}) {
  const [query, setQuery] = useState("");
  const [regional, setRegional] = useState(payload.regions !== undefined);
  const find = useServerFn(findMetaDraftRegions);
  const search = useMutation({
    mutationFn: () => {
      if (!scope) throw new Error("Conta não selecionada");
      return find({ data: { ...scope, query: query.trim() } });
    },
  });
  const regions = payload.regions ?? [];
  const options = availableMetaPlacements(
    payload.destination ?? "website",
    payload.publication?.platform,
  );
  const selected = payload.placements ?? [options[0]];
  return (
    <div className="grid gap-3">
      <StudioCard field="regions" title="Localização no Brasil" icon={MapPin}>
        <div className="studio-field-grid">
          <StudioChoice
            label="Brasil inteiro"
            icon={Globe2}
            selected={!regional}
            onClick={() => {
              setRegional(false);
              onChange({ regions: undefined });
            }}
          />
          <StudioChoice
            label="Regiões e estados"
            icon={MapPin}
            selected={regional}
            onClick={() => {
              if (!regional) {
                setRegional(true);
                onChange({ regions: [] });
              }
            }}
          />
        </div>
        {regional && (
          <>
            <div className="flex flex-wrap items-end gap-2">
              <label className="grid min-w-40 flex-1 gap-1 text-sm">
                Buscar região na Meta
                <input
                  className="min-h-11 rounded-lg border bg-background px-3"
                  value={query}
                  maxLength={80}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    search.reset();
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && scope && query.trim().length >= 2) {
                      event.preventDefault();
                      search.mutate();
                    }
                  }}
                />
              </label>
              <Button
                type="button"
                variant="outline"
                disabled={!scope || query.trim().length < 2 || search.isPending}
                onClick={() => search.mutate()}
              >
                <Search size={16} /> Buscar
              </Button>
            </div>
            {search.isError && (
              <p role="alert" className="text-sm">
                A Meta não retornou a lista de regiões.
              </p>
            )}
            {search.data?.length === 0 && (
              <p role="status" className="text-sm">
                Nenhuma região encontrada.
              </p>
            )}
            <ul className="flex flex-wrap gap-2">
              {search.data
                ?.filter((option) => !regions.some((region) => region.key === option.key))
                .map((option) => (
                  <li key={option.key}>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={regions.length >= 8}
                      onClick={() => onChange({ regions: [...regions, option] })}
                    >
                      <MapPin size={15} />
                      {option.name}
                    </Button>
                  </li>
                ))}
            </ul>
            <ul className="flex flex-wrap gap-2" aria-label="Regiões selecionadas">
              {regions.map((region) => (
                <li key={region.key}>
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label={`Remover ${region.name}`}
                    onClick={() =>
                      onChange({ regions: regions.filter((item) => item.key !== region.key) })
                    }
                  >
                    {region.name}
                    <X size={14} />
                  </Button>
                </li>
              ))}
            </ul>
            {regions.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Selecione uma região ou mantenha Brasil inteiro.
              </p>
            )}
          </>
        )}
      </StudioCard>
      <StudioCard field="placements" title="Posicionamentos" icon={LayoutGrid}>
        {(["facebook", "instagram"] as const).map((platform) => {
          const placements = options.filter((key) => key.startsWith(platform));
          if (!placements.length) return null;
          return (
            <fieldset key={platform} className="studio-field-grid">
              <legend className="mb-2 text-sm font-semibold">
                {platform === "facebook" ? "Facebook" : "Instagram"}
              </legend>
              {placements.map((key) => {
                const enabled = selected.includes(key);
                const unavailable = platform === "instagram" && !canInstagram;
                return (
                  <StudioChoice
                    key={key}
                    label={metaPlacementLabels[key]}
                    detail={unavailable ? "Requer perfil vinculado" : undefined}
                    icon={
                      key.endsWith("story") ? Smartphone : key.endsWith("reels") ? Film : LayoutGrid
                    }
                    selected={enabled}
                    disabled={unavailable || (enabled && selected.length === 1)}
                    onClick={() =>
                      onChange({
                        placements: enabled
                          ? selected.filter((item) => item !== key)
                          : [...selected, key],
                      })
                    }
                  />
                );
              })}
            </fieldset>
          );
        })}
      </StudioCard>
    </div>
  );
}
