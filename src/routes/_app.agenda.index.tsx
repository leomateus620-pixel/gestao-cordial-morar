import { createFileRoute } from "@tanstack/react-router";
import { RequireModuleAccess } from "@/components/auth/RequireModuleAccess";
import { useEffect, useMemo, useRef, useState } from "react";
import { AgendaFeedback, type AgendaFeedbackState } from "@/components/agenda/AgendaFeedback";
import { AgendaFilters } from "@/components/agenda/AgendaFilters";
import { AgendaFormModal } from "@/components/agenda/AgendaFormModal";
import { AgendaHero } from "@/components/agenda/AgendaHero";
import {
  AgendaListEmpty,
  AgendaListError,
  AgendaListSkeleton,
} from "@/components/agenda/AgendaListState";
import { AgendaSummaryCards } from "@/components/agenda/AgendaSummaryCards";
import { AgendaTimeline } from "@/components/agenda/AgendaTimeline";

import {
  defaultAgendaFilters,
  hasActiveAgendaFilters,
  useAgenda,
  type AgendaFilters as AgendaFiltersState,
} from "@/hooks/useAgenda";
import { useAgendaOptions } from "@/hooks/useAgendaOptions";
import { useSession } from "@/lib/auth-mock";
import { useApp } from "@/store/app-store";
import type { AgendaEvent, AgendaEventInput } from "@/types/agenda";

import { agendaSearch, filtersFromSearch, parseAgendaSearch } from "@/lib/agenda/filters";

export const Route = createFileRoute("/_app/agenda/")({
  head: () => ({ meta: [{ title: "Visitas e compromissos — Gestão Cordial" }] }),
  validateSearch: parseAgendaSearch,
  component: GuardedAgendaPage,
});

function GuardedAgendaPage() {
  return (
    <RequireModuleAccess module="agenda">
      <AgendaPage />
    </RequireModuleAccess>
  );
}

function AgendaPage() {
  const session = useSession();
  const search = Route.useSearch();
  const highlightedId = search.id;
  const agency = useApp((state) => state.agency);
  const navigate = Route.useNavigate();
  const filters = useMemo(() => filtersFromSearch(search, agency), [search, agency]);
  function setFilters(next: AgendaFiltersState) {
    void navigate({ to: ".", search: agendaSearch(next), resetScroll: false });
  }
  const [creating, setCreating] = useState(false);
  const [feedback, setFeedback] = useState<AgendaFeedbackState>(null);
  const unavailableDeepLink = useRef<string | null>(null);
  const canCreate = Boolean(session?.permissions.includes("agenda:write"));
  const {
    events,
    filteredEvents,
    stats,
    createEvent,
    editEvent,
    deleteEvent,
    canEdit,
    isLoading,
    isReady,
    isError,
    error,
    refetch,
  } = useAgenda("", filters, { scope: "geral" });
  const selected =
    !isError && highlightedId ? events.find((event) => event.id === highlightedId) : undefined;
  const open = creating || !!selected;
  function closeEvent() {
    setCreating(false);
    if (highlightedId)
      void navigate({ to: ".", search: agendaSearch(filters), replace: true, resetScroll: false });
  }

  useEffect(() => {
    if (!highlightedId || isError) return;
    const event = events.find((item) => item.id === highlightedId);
    if (!event) {
      // Só concluir "indisponível" depois de uma carga concluída com sucesso.
      if (isLoading || !isReady) return;
      if (unavailableDeepLink.current !== highlightedId) {
        unavailableDeepLink.current = highlightedId;
        setFeedback({
          message: "Compromisso indisponível ou sem permissão para este usuário.",
          tone: "error",
        });
      }
      return;
    }
    unavailableDeepLink.current = null;
  }, [events, highlightedId, isError, isLoading, isReady]);

  const { people, clientOptions } = useAgendaOptions(events, open);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 2800);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  function openCreate() {
    setCreating(true);
  }

  function openEvent(event: AgendaEvent) {
    setCreating(false);
    void navigate({
      to: ".",
      search: { ...agendaSearch(filters), id: event.id },
      resetScroll: false,
    });
  }

  async function save(input: AgendaEventInput) {
    try {
      if (selected) {
        const updated = await editEvent(selected, input);
        setFeedback(
          updated
            ? { message: `Compromisso “${updated.titulo}” atualizado.` }
            : { message: "Você não pode editar este compromisso.", tone: "error" },
        );
        return;
      }
      const created = await createEvent(input);
      setFeedback({ message: `Compromisso “${created.titulo}” agendado.` });
    } catch (err) {
      setFeedback({ message: `Não foi possível salvar: ${(err as Error).message}`, tone: "error" });
      throw err;
    }
  }

  async function removeEvent(event: AgendaEvent) {
    try {
      await deleteEvent(event.id);
      setFeedback({
        message: `Compromisso “${event.titulo}” excluído do sistema e do Google Agenda.`,
      });
      closeEvent();
    } catch (err) {
      setFeedback({
        message: `Não foi possível excluir: ${(err as Error).message}`,
        tone: "error",
      });
      throw err;
    }
  }

  const hasActiveFilters = hasActiveAgendaFilters(filters);

  return (
    <div className="space-y-3">
      <AgendaHero
        variant="geral"
        filters={filters}
        onFiltersChange={setFilters}
        canCreate={canCreate}
        isCreating={open && !selected}
        onCreate={openCreate}
      />

      <AgendaFilters
        filters={filters}
        onFiltersChange={setFilters}
        people={people}
        clients={clientOptions}
        resultText={
          isReady
            ? `${filteredEvents.length} compromisso${filteredEvents.length === 1 ? "" : "s"}`
            : undefined
        }
      />

      <AgendaSummaryCards
        variant="geral"
        ready={isReady}
        stats={stats as never}
        filters={filters}
        onFiltersChange={setFilters}
      />

      <section aria-label="Compromissos">
        {isLoading ? (
          <AgendaListSkeleton />
        ) : isError ? (
          <AgendaListError message={error?.message} onRetry={() => refetch()} />
        ) : filteredEvents.length === 0 ? (
          <AgendaListEmpty
            title="Nenhum compromisso encontrado"
            description={
              hasActiveFilters
                ? "Nada corresponde ao recorte atual. Ajuste ou limpe os filtros para ver mais."
                : "A agenda da equipe está vazia. Registre o primeiro compromisso."
            }
            hasFilters={hasActiveFilters}
            onClearFilters={() => setFilters(defaultAgendaFilters)}
            canCreate={false}
            createLabel="Novo compromisso"
            onCreate={openCreate}
          />
        ) : (
          <AgendaTimeline events={filteredEvents} onOpen={openEvent} canEdit={canEdit} />
        )}
      </section>

      <AgendaFeedback feedback={feedback} />

      {open && (
        <AgendaFormModal
          open={open}
          event={selected}
          key={selected?.id ?? "new"}
          onOpenChange={(next) => {
            if (!next) closeEvent();
          }}
          onSubmit={save}
          onDelete={removeEvent}
          canEdit={selected ? canEdit(selected) : canCreate}
          clients={clientOptions}
          people={people}
          currentUser={session ? { id: session.id, nome: session.nome } : undefined}
        />
      )}
    </div>
  );
}
