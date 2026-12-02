import { agendaSearch, filtersFromSearch, parseAgendaSearch } from "@/lib/agenda/filters";
import { createFileRoute } from "@tanstack/react-router";
import { RequireModuleAccess } from "@/components/auth/RequireModuleAccess";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listAgendaReferenceSummaries } from "@/lib/agenda/agenda-attachments.functions";
import { AgendaFeedback, type AgendaFeedbackState } from "@/components/agenda/AgendaFeedback";
import { AgendaFilters } from "@/components/agenda/AgendaFilters";
import { AgendaPhotoFormModal } from "@/components/agenda/AgendaPhotoFormModal";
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

export const Route = createFileRoute("/_app/agenda/fotos")({
  head: () => ({
    meta: [
      { title: "Agenda de fotos — Gestão Cordial" },
      {
        name: "description",
        content:
          "Agenda compartilhada de sessões de fotos e vídeos dos imóveis captados pela imobiliária.",
      },
    ],
  }),
  validateSearch: parseAgendaSearch,
  component: GuardedFotosPage,
});

function GuardedFotosPage() {
  return (
    <RequireModuleAccess module="agenda">
      <AgendaFotosPage />
    </RequireModuleAccess>
  );
}

function AgendaFotosPage() {
  const session = useSession();
  const [creating, setCreating] = useState(false);
  const search = Route.useSearch();
  const highlightedId = search.id;
  const agency = useApp((state) => state.agency);
  const navigate = Route.useNavigate();
  const filters = useMemo(() => filtersFromSearch(search, agency), [search, agency]);
  function setFilters(next: AgendaFiltersState) {
    void navigate({ to: ".", search: agendaSearch(next), resetScroll: false });
  }
  const unavailableDeepLink = useRef<string | null>(null);
  const [feedback, setFeedback] = useState<AgendaFeedbackState>(null);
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
  } = useAgenda("", filters, { scope: "fotos" });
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
          message: "Sessão indisponível ou sem permissão para este usuário.",
          tone: "error",
        });
      }
      return;
    }
    unavailableDeepLink.current = null;
  }, [events, highlightedId, isError, isLoading, isReady]);

  const { people, clientOptions } = useAgendaOptions(events);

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
    // Ensure any event created from this view is a photo/video appointment
    // so it stays visible to every operational user through the shared RLS path.
    const photoInput: AgendaEventInput =
      input.tipo === "fotos" || input.tipo === "video" ? input : { ...input, tipo: "fotos" };
    try {
      if (selected) {
        const updated = await editEvent(selected, photoInput);
        setFeedback(
          updated
            ? { message: `Sessão “${updated.titulo}” atualizada.` }
            : { message: "Você não pode editar esta sessão de fotos.", tone: "error" },
        );
        return updated;
      }
      const created = await createEvent(photoInput);
      setFeedback({ message: `Sessão “${created.titulo}” agendada.` });
      return created;
    } catch (err) {
      setFeedback({ message: `Não foi possível salvar: ${(err as Error).message}`, tone: "error" });
      throw err;
    }
  }

  async function removeEvent(event: AgendaEvent) {
    try {
      await deleteEvent(event.id);
      setFeedback({ message: `Sessão “${event.titulo}” excluída do sistema e do Google Agenda.` });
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

  // Uma única consulta agregada resolve os indicadores de referência da lista.
  const loadReferences = useServerFn(listAgendaReferenceSummaries);
  const eventIds = useMemo(() => filteredEvents.map((item) => item.id), [filteredEvents]);
  const referencesQuery = useQuery({
    queryKey: [
      "agenda",
      "references",
      session?.id,
      session?.perfil,
      filters.imobiliaria,
      eventIds.join("|"),
    ],
    queryFn: () => loadReferences({ data: { eventIds } }),
    enabled: eventIds.length > 0,
    staleTime: 60_000,
  });
  const referenceLinks = useMemo(
    () =>
      new Set(
        (referencesQuery.data ?? [])
          .filter((item) => Boolean(item.linkUrl))
          .map((item) => item.eventId),
      ),
    [referencesQuery.data],
  );

  return (
    <div className="space-y-3">
      <AgendaHero
        variant="fotos"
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
            ? `${filteredEvents.length} sess${filteredEvents.length === 1 ? "ão" : "ões"}`
            : undefined
        }
      />

      <AgendaSummaryCards
        variant="fotos"
        ready={isReady}
        stats={stats as never}
        filters={filters}
        onFiltersChange={setFilters}
      />

      <section aria-label="Sessões agendadas">
        {isLoading ? (
          <AgendaListSkeleton />
        ) : isError ? (
          <AgendaListError message={error?.message} onRetry={() => refetch()} />
        ) : filteredEvents.length === 0 ? (
          <AgendaListEmpty
            title="Nenhuma sessão de fotos encontrada"
            description={
              hasActiveFilters
                ? "Nada corresponde ao recorte atual. Ajuste ou limpe os filtros para ver mais."
                : "Nenhuma sessão de fotos ou vídeo agendada. Registre a primeira sessão."
            }
            hasFilters={hasActiveFilters}
            onClearFilters={() => setFilters(defaultAgendaFilters)}
            canCreate={false}
            createLabel="Nova sessão"
            onCreate={openCreate}
          />
        ) : (
          <AgendaTimeline
            events={filteredEvents}
            onOpen={openEvent}
            canEdit={canEdit}
            variant="fotos"
            referenceLinks={referenceLinks}
          />
        )}
      </section>

      <AgendaFeedback feedback={feedback} />

      {open && (
        <AgendaPhotoFormModal
          open={open}
          event={selected}
          key={selected?.id ?? "new"}
          onOpenChange={(next) => {
            if (!next) closeEvent();
          }}
          onSubmit={save}
          onDelete={removeEvent}
          canEdit={selected ? canEdit(selected) : canCreate}
          currentUser={session ? { id: session.id, nome: session.nome } : undefined}
        />
      )}
    </div>
  );
}
