import { Link } from "@tanstack/react-router";
import { Building2, CalendarCheck2, Camera, Menu, Plus } from "lucide-react";
import { GoogleCalendarCard } from "@/components/configuracoes/GoogleCalendarCard";
import { AssistantLauncherButton } from "@/components/assistant/AssistantLauncher";
import { NotificationBell } from "@/components/notification-bell";
import { SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { agendaSearch, type AgendaFilters } from "@/lib/agenda/filters";
import { cn } from "@/lib/utils";

export type AgendaHeroVariant = "geral" | "fotos";
const views = [
  { key: "geral", to: "/agenda", label: "Compromissos", icon: CalendarCheck2 },
  { key: "fotos", to: "/agenda/fotos", label: "Fotos", icon: Camera },
] as const;

export function AgendaHero({
  variant,
  filters,
  onFiltersChange,
  canCreate,
  isCreating,
  onCreate,
}: {
  variant: AgendaHeroVariant;
  filters: AgendaFilters;
  onFiltersChange: (filters: AgendaFilters) => void;
  canCreate: boolean;
  isCreating: boolean;
  onCreate: () => void;
}) {
  const photos = variant === "fotos";
  const Icon = photos ? Camera : CalendarCheck2;
  return (
    <header
      aria-labelledby="agenda-hero-title"
      className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
    >
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-2 border-l-4 px-3 py-3 sm:px-5",
          photos ? "border-l-violet-700" : "border-l-primary",
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Abrir navegação principal"
              className="size-11 lg:hidden"
            >
              <Menu />
            </Button>
          </SheetTrigger>
          <Icon
            aria-hidden
            className={cn("hidden size-5 sm:block", photos ? "text-violet-700" : "text-primary")}
          />
          <h1
            id="agenda-hero-title"
            className="font-display text-lg font-semibold tracking-tight sm:text-2xl"
          >
            {photos ? "Agenda de Fotos" : "Agenda"}
          </h1>
        </div>
        {canCreate && (
          <Button className="min-h-11 gap-1.5" onClick={onCreate} disabled={isCreating}>
            <Plus aria-hidden className="size-4" />
            {photos ? "Agendar sessão" : "Novo compromisso"}
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border bg-muted/25 px-3 py-1.5 sm:px-5">
        <nav aria-label="Selecionar área da agenda" className="flex gap-1">
          {views.map((view) => (
            <Link
              key={view.key}
              to={view.to}
              search={agendaSearch(filters, view.key)}
              aria-current={view.key === variant ? "page" : undefined}
              className={cn(
                "inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-primary",
                view.key === variant
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              <view.icon className="size-4" aria-hidden />
              {view.label}
            </Link>
          ))}
        </nav>
        <label className="inline-flex min-w-0 items-center gap-1 text-xs font-medium text-primary sm:ml-auto">
          <Building2 className="size-4" aria-hidden />
          <span className="sr-only">Imobiliária</span>
          <select
            aria-label="Imobiliária"
            value={filters.imobiliaria}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                imobiliaria: e.target.value as AgendaFilters["imobiliaria"],
              })
            }
            className="min-h-10 rounded-md bg-transparent px-1 focus-visible:outline-2"
          >
            <option value="todas">Todas as imobiliárias</option>
            <option value="cordial">Cordial</option>
            <option value="morar">Morar</option>
            <option value="ambas">Ambas</option>
          </select>
        </label>
        <div className="ml-auto flex items-center gap-1 sm:ml-0">
          <GoogleCalendarCard variant="icon" />
          <AssistantLauncherButton variant="mobile" />
          <NotificationBell />
        </div>
      </div>
    </header>
  );
}
