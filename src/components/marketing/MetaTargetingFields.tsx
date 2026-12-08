import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MapPin, Search, X } from "lucide-react";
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
    <div className="grid gap-4 rounded-xl border bg-card/80 p-4">
      <fieldset className="space-y-3">
        <legend className="font-semibold">Localização no Brasil</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            checked={!regional}
            onChange={() => {
              setRegional(false);
              onChange({ regions: undefined });
            }}
          />
          Brasil inteiro
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            checked={regional}
            onChange={() => {
              setRegional(true);
              onChange({ regions: [] });
            }}
          />{" "}
          Regiões e estados
        </label>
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
      </fieldset>
      <fieldset className="grid gap-1 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Posicionamentos</legend>
        {options.map((key) => (
          <label key={key} className="flex min-h-10 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={selected.includes(key)}
              disabled={
                (key.startsWith("instagram_") && !canInstagram) ||
                (selected.length === 1 && selected.includes(key))
              }
              onChange={(event) =>
                onChange({
                  placements: event.target.checked
                    ? [...selected, key]
                    : selected.filter((item) => item !== key),
                })
              }
            />
            {metaPlacementLabels[key]}
          </label>
        ))}
      </fieldset>
    </div>
  );
}
