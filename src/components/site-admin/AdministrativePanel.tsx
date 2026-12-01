import { useState, type ReactNode } from "react";
import type { SiteBrand } from "@/lib/cordial-site/brand";
import { Button } from "@/components/ui/button";
import { SitePanel, type BrandDraft, type PanelArea } from "./SitePanel";

const contexts = [
  ["cordial", "Site Cordial"],
  ["morar", "Site Morar"],
  ["sistema", "Sistema"],
] as const;
export type PanelContext = (typeof contexts)[number][0];

export function AdministrativePanel({
  admin,
  selectedContext,
  area,
  navigate,
  system,
  operations,
}: {
  admin: boolean;
  selectedContext?: PanelContext;
  area: PanelArea;
  navigate: (context: PanelContext, area: PanelArea) => void;
  system: ReactNode;
  operations: Partial<Record<SiteBrand, ReactNode>>;
}) {
  const [drafts, setDrafts] = useState<Partial<Record<SiteBrand, BrandDraft>>>({});
  const context = admin ? (selectedContext ?? "cordial") : "sistema";
  const go = (next: PanelContext, nextArea: PanelArea = "exibicao") => navigate(next, nextArea);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <h1 className="text-2xl font-semibold">Painel administrativo</h1>
      <nav className="flex flex-wrap gap-2" aria-label="Contexto administrativo">
        {contexts
          .filter(([key]) => admin || key === "sistema")
          .map(([key, label]) => (
            <Button
              type="button"
              key={key}
              variant={key === context ? "secondary" : "outline"}
              aria-current={key === context ? "page" : undefined}
              onClick={() => go(key)}
            >
              {label}
              {key !== "sistema" && drafts[key] && (
                <span className="text-xs text-muted-foreground">· rascunho</span>
              )}
            </Button>
          ))}
      </nav>
      {context === "sistema" ? (
        system
      ) : (
        <SitePanel
          key={context}
          brand={context}
          area={area}
          draft={drafts[context]}
          operations={operations[context]}
          changeArea={(next) => go(context, next)}
          setDraft={(draft) => setDrafts((previous) => ({ ...previous, [context]: draft }))}
        />
      )}
    </div>
  );
}
