import { Link } from "@tanstack/react-router";
import { CalendarDays, Camera, ChevronRight } from "lucide-react";
import { useAgenda, defaultAgendaFilters } from "@/hooks/useAgenda";
import { agendaStatusLabel } from "@/types/agenda";
import { Button } from "@/components/ui/button";

const day = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const time = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
});
export function DashboardTodayAgenda({ agency }: { agency: "todas" | "cordial" | "morar" }) {
  const agenda = useAgenda(
    "",
    { ...defaultAgendaFilters, imobiliaria: agency },
    { scope: "geral" },
  );
  const now = new Date();
  const today = day.format(now);
  const upcoming = agenda.events
    .filter(
      (e) =>
        e.status !== "cancelado" &&
        e.status !== "concluido" &&
        ((e.diaInteiro && day.format(new Date(e.inicio)) === today) ||
          Date.parse(e.fim ?? e.inicio) >= now.getTime()),
    )
    .sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio));
  const next = upcoming[0];
  return (
    <section
      className="mb-4 rounded-2xl border border-border bg-card p-4 sm:px-5"
      aria-labelledby="dashboard-agenda-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="dashboard-agenda-title"
          className="flex items-center gap-2 font-display text-lg font-semibold"
        >
          <CalendarDays className="size-5 text-primary" aria-hidden />
          Agenda de hoje
        </h2>
        <nav aria-label="Agendas" className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm" className="min-h-10">
            <Link to="/agenda" search={{ imobiliaria: agency, periodo: "hoje" }}>
              Ver agenda
              <ChevronRight aria-hidden />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="min-h-10">
            <Link to="/agenda/fotos" search={{ imobiliaria: agency }}>
              <Camera aria-hidden />
              Agenda de Fotos
            </Link>
          </Button>
        </nav>
      </div>
      <div className="mt-3 min-h-12 border-t border-border pt-3 text-sm" aria-live="polite">
        {agenda.isError ? (
          <p role="alert">
            Não foi possível carregar os compromissos.{" "}
            <Button variant="link" onClick={() => void agenda.refetch()}>
              Tentar novamente
            </Button>
          </p>
        ) : !agenda.isReady ? (
          <p>Consultando a agenda…</p>
        ) : !next ? (
          <p>Nenhum próximo compromisso agendado.</p>
        ) : (
          <Link
            to="/agenda"
            search={{ id: next.id, imobiliaria: agency }}
            className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-md text-foreground focus-visible:outline-2"
          >
            <span className="text-xs font-semibold text-muted-foreground">
              {day.format(new Date(next.inicio)) === today
                ? "Hoje"
                : "Próximo compromisso · " + day.format(new Date(next.inicio))}
            </span>
            <strong className="font-mono text-lg text-primary">
              {next.diaInteiro ? "Dia inteiro" : time.format(new Date(next.inicio))}
            </strong>
            <span className="min-w-0 break-words font-semibold">{next.titulo}</span>
            <span className="rounded-full bg-muted px-2 py-1 text-xs">
              {agendaStatusLabel[next.status]}
            </span>
          </Link>
        )}
      </div>
    </section>
  );
}
