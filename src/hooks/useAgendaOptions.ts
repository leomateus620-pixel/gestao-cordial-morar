import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { AgendaEvent } from "@/types/agenda";
import { listCorretores } from "@/lib/corretores/corretores.functions";
import { useSession } from "@/lib/auth-mock";

type Option = { id: string; nome: string };
function unique(values: Option[]) {
  return [...new Map(values.map((p) => [p.id, p])).values()].sort((a, b) =>
    a.nome.localeCompare(b.nome, "pt-BR"),
  );
}
export function useAgendaOptions(events: AgendaEvent[], loadBrokers = false) {
  const session = useSession();
  const brokers = useQuery({
    queryKey: ["corretores", "profiles", session?.id, session?.perfil],
    queryFn: () => listCorretores(),
    enabled: Boolean(session && loadBrokers),
    staleTime: 60_000,
  });
  return useMemo(() => {
    const people: Option[] = session ? [{ id: session.id, nome: session.nome }] : [];
    const clients: Option[] = [];
    for (const event of events) {
      if (event.responsavelPrincipalId && event.responsavelPrincipalNome)
        people.push({ id: event.responsavelPrincipalId, nome: event.responsavelPrincipalNome });
      for (const person of event.participantes)
        people.push({ id: person.userId, nome: person.nome });
      if (event.clienteId && event.clienteNome)
        clients.push({ id: event.clienteId, nome: event.clienteNome });
    }
    for (const broker of brokers.data ?? []) people.push(broker);
    return { people: unique(people), clientOptions: unique(clients) };
  }, [session, events, brokers.data]);
}
