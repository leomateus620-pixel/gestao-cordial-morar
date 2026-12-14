import { matchesAttendanceDateRange, type AttendanceDateRange } from "@/lib/atendimentos/period";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import type { ContactSubmission, IntakeCommand } from "@/lib/attendances/contact";
import { useMemo, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-mock";
import { canAccessModule } from "@/lib/access-control";
import {
  createAttendance,
  deleteAttendance,
  findClientByContact,
  listAttendanceBrokers,
  listAttendances,
  transitionAttendanceStage,
  updateAttendance,
} from "@/lib/attendances/attendances.functions";
import { createClient } from "@/lib/clients/clients.functions";
import { CLIENTS_QUERY_KEY } from "@/hooks/useClients";
import { useApp } from "@/store/app-store";
import {
  atendimentoMatchesAgency,
  atendimentoMatchesSearch,
  hydrateAtendimentoRelationships,
  isAtendimentoOverdue,
} from "@/services/atendimentos";
import { matchesTrack, type CommercialTrack } from "@/lib/atendimentos/track";
import {
  ATTENDANCES_QUERY_KEY,
  attendanceListQueryKey,
  attendanceBrokersQueryKey,
  attendanceHistoryQueryKey,
} from "@/lib/atendimentos/query-cache";
export {
  ATTENDANCES_QUERY_KEY,
  ATTENDANCE_BROKERS_QUERY_KEY,
  attendanceListQueryKey,
  attendanceHistoryQueryKey,
} from "@/lib/atendimentos/query-cache";
import {
  ACTIVE_PIPELINE_STAGES,
  type Atendimento,
  type AtendimentoCreateInput,
  type AtendimentoFinalidade,
  type AtendimentoStatus,
  type FonteProspeccao,
  type OrigemLeadAtendimento,
  type PipelineStage,
  type PrioridadeAtendimento,
  type TipoImovelInteresse,
} from "@/types/atendimento";
import type { ClientCreateInput, ClientPurpose, ClientStatus, LeadOrigin } from "@/types/client";

const ACTIVE_STAGES_FOR_COUNT = new Set<PipelineStage>(ACTIVE_PIPELINE_STAGES);

export type AtendimentoPeriodFilter =
  | "todos"
  | "hoje"
  | "sete_dias"
  | "mes"
  | "ultimos_30"
  | "trimestre"
  | "ano"
  | "personalizado";

export type AtendimentoFilters = {
  status: "todos" | AtendimentoStatus;
  finalidade: "todos" | AtendimentoFinalidade;
  tipoImovel: "todos" | TipoImovelInteresse;
  origem: "todos" | OrigemLeadAtendimento;
  fonteProspeccao: "todos" | FonteProspeccao | "nao_informado";
  corretor: "todos" | string;
  prioridade: "todos" | PrioridadeAtendimento;
  periodo: AtendimentoPeriodFilter;
  periodoPersonalizado?: AttendanceDateRange;
};

export const defaultAtendimentoFilters: AtendimentoFilters = {
  status: "todos",
  finalidade: "todos",
  tipoImovel: "todos",
  origem: "todos",
  fonteProspeccao: "todos",
  corretor: "todos",
  prioridade: "todos",
  periodo: "todos",
};

export function useAttendances(
  query: string,
  filters: AtendimentoFilters,
  track?: CommercialTrack,
  options: { agency?: "todas" | "cordial" | "morar" } = {},
) {
  const user = useSession();
  const selectedAgency = useApp((state) => state.agency);
  const agency = options.agency ?? selectedAgency;
  const imoveis = useApp((state) => state.imoveis);
  const corretores = useApp((state) => state.corretores);
  const qc = useQueryClient();
  const stageTransitionsInFlight = useRef(new Set<string>());
  const queryKey = attendanceListQueryKey(user?.id);

  const attendancesQuery = useQuery({
    queryKey,
    queryFn: () => listAttendances(),
    enabled: canAccessModule(user, "atendimentos"),
    staleTime: 15_000,
  });

  const atendimentos = useMemo(
    () =>
      (attendancesQuery.data ?? []).map((atendimento) =>
        hydrateAtendimentoRelationships(atendimento, { imoveis, corretores }),
      ),
    [attendancesQuery.data, corretores, imoveis],
  );

  const invalidate = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ATTENDANCES_QUERY_KEY }),
      qc.invalidateQueries({ queryKey: ["equipe-performance"] }),
    ]);

  const createMutation = useAttendanceIntake();
  const updateMutation = useMutation({
    mutationFn: (vars: {
      id: string;
      patch: Parameters<typeof updateAttendance>[0]["data"]["patch"];
    }) => updateAttendance({ data: { id: vars.id, patch: vars.patch } }),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey, exact: true });
      return { queryKey };
    },
    onSuccess: (updated, { patch }, context) => {
      const onlyReturn = Boolean(
        patch.proximoRetorno &&
        Object.keys(patch).every((key) =>
          ["proximoRetorno", "proximoPasso", "status"].includes(key),
        ),
      );
      qc.setQueryData<Atendimento[]>(context.queryKey, (current) =>
        current?.map((item) => {
          if (item.id !== updated.id) return item;
          // The write DTO doesn't contain relationships or activity. Preserve them
          // on a scheduled return instead of reloading the whole portfolio.
          if (onlyReturn)
            return {
              ...item,
              proximoRetorno: updated.proximoRetorno,
              proximoPasso: updated.proximoPasso,
              status: updated.status,
              atualizadoEm: updated.atualizadoEm,
            };
          // A transfer creates a new assignment in the database. Wait for the
          // authorized list below rather than moving the card to its creation date.
          if (item.corretorId !== updated.corretorId || item.imobiliaria !== updated.imobiliaria)
            return item;
          return { ...updated, encaminhadoEm: item.encaminhadoEm };
        }),
      );
      void qc.invalidateQueries({ queryKey: attendanceHistoryQueryKey(updated.id) });
      if ("proximoRetorno" in patch) void qc.invalidateQueries({ queryKey: ["agenda", "events"] });
      if (onlyReturn) {
        void qc.invalidateQueries({ queryKey: context.queryKey, exact: true, refetchType: "none" });
        void qc.invalidateQueries({ queryKey: ["equipe-performance"] });
      } else return invalidate();
    },
    onError: (_error, _vars, context) => {
      if (context) void qc.invalidateQueries({ queryKey: context.queryKey, exact: true });
    },
  });
  const brokersQuery = useAttendanceBrokers();
  const stageMutation = useMutation({
    mutationFn: (vars: { id: string; to: PipelineStage }) =>
      transitionAttendanceStage({ data: vars }),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey, exact: true });
      return { queryKey };
    },
    // Keep the source untouched during the request. A refused move has nothing to undo.
    onSuccess: (updated, _variables, context) => {
      qc.setQueryData<Atendimento[]>(context.queryKey, (current) =>
        current?.map((item) =>
          item.id === updated.id
            ? { ...item, ...updated, visita: item.visita, ultimaAcao: item.ultimaAcao }
            : item,
        ),
      );
      void qc.invalidateQueries({ queryKey: context.queryKey, exact: true, refetchType: "none" });
      void qc.invalidateQueries({ queryKey: attendanceHistoryQueryKey(updated.id) });
      void qc.invalidateQueries({ queryKey: ["equipe-performance"] });
    },
    onError: (_error, _variables, context) => {
      if (context) void qc.invalidateQueries({ queryKey: context.queryKey, exact: true });
    },
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => deleteAttendance({ data: { id } }),
    onSuccess: invalidate,
  });

  const agencyAtendimentos = useMemo(
    () => atendimentos.filter((item) => atendimentoMatchesAgency(item, agency)),
    [agency, atendimentos],
  );

  // Trilha comercial (Vendas/Aluguéis) — filtragem canônica antes de qualquer agregação.
  const trackAtendimentos = useMemo(
    () =>
      track ? agencyAtendimentos.filter((item) => matchesTrack(item, track)) : agencyAtendimentos,
    [agencyAtendimentos, track],
  );

  // Contagens ativas por trilha para o seletor (independem do filtro/busca atuais).
  const trackCounts = useMemo(() => {
    const now = new Date();
    const active = (a: Atendimento) => ACTIVE_STAGES_FOR_COUNT.has(a.pipelineStage);
    const venda = agencyAtendimentos.filter((a) => matchesTrack(a, "venda"));
    const aluguel = agencyAtendimentos.filter((a) => matchesTrack(a, "aluguel"));
    return {
      venda: {
        total: venda.filter(active).length,
        overdue: venda.filter((a) => isAtendimentoOverdue(a, now)).length,
      },
      aluguel: {
        total: aluguel.filter(active).length,
        overdue: aluguel.filter((a) => isAtendimentoOverdue(a, now)).length,
      },
    };
  }, [agencyAtendimentos]);

  const filteredAtendimentos = useMemo(
    () =>
      trackAtendimentos.filter((item) => {
        if (!atendimentoMatchesSearch(item, query)) return false;
        if (filters.status !== "todos" && item.status !== filters.status) return false;
        if (filters.finalidade !== "todos" && item.finalidade !== filters.finalidade) return false;
        if (filters.tipoImovel !== "todos" && item.tipoImovel !== filters.tipoImovel) return false;
        if (filters.origem !== "todos" && item.origem !== filters.origem) return false;
        if (filters.fonteProspeccao === "nao_informado" && item.fonteProspeccao) return false;
        if (
          filters.fonteProspeccao !== "todos" &&
          filters.fonteProspeccao !== "nao_informado" &&
          item.fonteProspeccao !== filters.fonteProspeccao
        )
          return false;
        if (filters.prioridade !== "todos" && item.prioridade !== filters.prioridade) return false;
        if (filters.corretor !== "todos" && item.corretorId !== filters.corretor) return false;
        if (filters.periodo === "personalizado") {
          if (
            !filters.periodoPersonalizado ||
            !matchesAttendanceDateRange(item.criadoEm, filters.periodoPersonalizado)
          )
            return false;
        } else if (!matchesPeriod(item, filters.periodo)) return false;
        return true;
      }),
    [trackAtendimentos, filters, query],
  );

  const stats = useMemo(() => getStats(filteredAtendimentos), [filteredAtendimentos]);

  // Resultados da busca que estão fora da aba/imobiliária atual (para avisar o usuário).
  const searchOutsideScope = useMemo(() => {
    if (!query.trim()) return [] as Atendimento[];
    const inScope = new Set(filteredAtendimentos.map((a) => a.id));
    return atendimentos.filter((a) => !inScope.has(a.id) && atendimentoMatchesSearch(a, query));
  }, [atendimentos, filteredAtendimentos, query]);

  return {
    agency,
    allAtendimentos: atendimentos,
    searchOutsideScope,
    atendimentos: agencyAtendimentos,
    trackAtendimentos,
    trackCounts,
    brokers:
      user?.perfil === "atendimentos_viewer"
        ? brokersFromAttendances(atendimentos)
        : (brokersQuery.data ?? []),
    filteredAtendimentos,
    stats,
    isLoading: attendancesQuery.isLoading,
    isFetching: attendancesQuery.isFetching,
    /** True somente após uma carga concluída com sucesso (evita falso "não encontrado"). */
    isReady: attendancesQuery.isSuccess,
    dataUpdatedAt: attendancesQuery.dataUpdatedAt,
    isError: attendancesQuery.isError,
    error: attendancesQuery.error as Error | null,
    refetch: () => attendancesQuery.refetch(),
    isSaving: createMutation.isPending,
    addAtendimento: createMutation.submit,
    transitionStage: async (id: string, to: PipelineStage) => {
      const current = atendimentos.find((item) => item.id === id);
      if (!current) throw new Error("Atendimento não encontrado.");
      if (current.pipelineStage === to) return current;
      if (stageTransitionsInFlight.current.has(id)) {
        throw new Error("A mudança de etapa deste atendimento já está em andamento.");
      }
      stageTransitionsInFlight.current.add(id);
      try {
        return await stageMutation.mutateAsync({ id, to });
      } finally {
        stageTransitionsInFlight.current.delete(id);
      }
    },
    convertAtendimento: async (id: string) => {
      const atendimento = atendimentos.find((a) => a.id === id);
      if (!atendimento) throw new Error("Atendimento não encontrado.");
      if (atendimento.clienteConvertidoId) {
        throw new Error("Este atendimento já foi vinculado a um cliente.");
      }
      // Deduplicate by phone/email/document before creating a new client.
      const existing = await findClientByContact({
        data: { phone: atendimento.telefone, email: atendimento.email },
      });
      let clientId: string;
      if (existing && existing.length > 0) {
        clientId = existing[0].id;
      } else {
        const clientInput = atendimentoToClientInput(atendimento);
        const created = await createClient({ data: clientInput });
        clientId = created.id;
      }
      const stamp = formatHistoryStamp(new Date());
      const linkNote = existing?.length
        ? `[${stamp}] Cliente vinculado a cadastro existente.`
        : `[${stamp}] Cliente vinculado: cadastro criado em Clientes.`;
      const observacoes = atendimento.observacoes?.trim()
        ? `${atendimento.observacoes.trim()}\n${linkNote}`
        : linkNote;
      await updateMutation.mutateAsync({
        id,
        patch: {
          convertidoEmCliente: true,
          clienteConvertidoId: clientId,
          observacoes,
        },
      });
      qc.invalidateQueries({ queryKey: CLIENTS_QUERY_KEY });
      return { id: clientId };
    },
    updateAtendimento: updateMutation.mutateAsync,
    removeAtendimento: removeMutation.mutateAsync,
    isTransitioningStage: stageMutation.isPending,
  };
}

function formatHistoryStamp(date: Date) {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mi = String(date.getMinutes()).padStart(2, "0");
  return `${dd}/${mm} ${hh}:${mi}`;
}

const ORIGIN_MAP: Record<OrigemLeadAtendimento, LeadOrigin> = {
  whatsapp: "whatsapp",
  ligacao: "outro",
  email: "outro",
  instagram: "instagram",
  indicacao: "indicacao",
  site: "site",
  portal: "portal",
  presencial: "presencial",
  porta_fria: "outro",
  patrocinio: "patrocinio",
  outro: "outro",
};

const STATUS_MAP: Record<AtendimentoStatus, ClientStatus> = {
  novo: "novo",
  em_atendimento: "em_atendimento",
  aguardando_retorno: "aguardando_retorno",
  visita_agendada: "visita_agendada",
  proposta_enviada: "proposta_enviada",
  negociacao: "em_negociacao",
  fechado: "fechado",
  perdido: "perdido",
  sem_retorno: "sem_retorno",
  arquivado: "perdido",
};

function finalidadeToPurpose(value: AtendimentoFinalidade): ClientPurpose {
  return value === "compra" ? "compra" : value === "aluguel" ? "aluguel" : "ambos";
}

function atendimentoToClientInput(a: Atendimento): ClientCreateInput {
  const notesParts = [a.observacoes?.trim(), a.historicoInicial?.trim()].filter((v): v is string =>
    Boolean(v && v.length),
  );
  return {
    fullName: a.clienteNome,
    phone: a.telefone,
    email: a.email,
    clientType: "comprador",
    contactPreference: a.contatoPreferencial,
    leadOrigin: ORIGIN_MAP[a.origem] ?? "outro",
    brand: a.imobiliaria,
    assignedBrokerId: a.corretorId,
    assignedBrokerName: a.corretorNome,
    purpose: finalidadeToPurpose(a.finalidade),
    propertyType: a.tipoImovel,
    bedrooms: a.dormitorios,
    neighborhood: a.bairroInteresse,
    minBudget: a.orcamentoMin,
    maxBudget: a.orcamentoMax,
    notes: notesParts.length ? notesParts.join("\n\n") : undefined,
    nextStep: a.proximoPasso,
    nextFollowUpAt: a.proximoRetorno,
    status: STATUS_MAP[a.status] ?? "novo",
  };
}

function getStats(atendimentos: Atendimento[]) {
  const status = atendimentos.reduce<Partial<Record<AtendimentoStatus, number>>>((acc, item) => {
    acc[item.status] = (acc[item.status] ?? 0) + 1;
    return acc;
  }, {});
  const budgetValues = atendimentos
    .map((item) => {
      if (item.orcamentoMin && item.orcamentoMax) {
        return (item.orcamentoMin + item.orcamentoMax) / 2;
      }
      return item.orcamentoMax ?? item.orcamentoMin;
    })
    .filter((value): value is number => typeof value === "number" && value > 0);
  const now = new Date();
  const pipeline = atendimentos.reduce<Partial<Record<PipelineStage, number>>>((acc, item) => {
    acc[item.pipelineStage] = (acc[item.pipelineStage] ?? 0) + 1;
    return acc;
  }, {});

  return {
    status,
    pipeline,
    overdue: atendimentos.filter((item) => isAtendimentoOverdue(item, now)).length,
    compra: atendimentos.filter((i) => i.finalidade === "compra" || i.finalidade === "ambos")
      .length,
    aluguel: atendimentos.filter((i) => i.finalidade === "aluguel" || i.finalidade === "ambos")
      .length,
    ticketMedio: budgetValues.length
      ? budgetValues.reduce((total, value) => total + value, 0) / budgetValues.length
      : 0,
    leadsMes: atendimentos.filter((i) => {
      const created = new Date(i.criadoEm);
      return created.getMonth() === now.getMonth() && created.getFullYear() === now.getFullYear();
    }).length,
  };
}

function matchesPeriod(
  item: Atendimento,
  period: Exclude<AtendimentoPeriodFilter, "personalizado">,
) {
  if (period === "todos") return true;
  const created = new Date(item.criadoEm);
  if (Number.isNaN(created.getTime())) return false;
  const now = new Date();
  if (period === "hoje") return created.toDateString() === now.toDateString();
  if (period === "sete_dias") return now.getTime() - created.getTime() <= 7 * 24 * 60 * 60 * 1000;
  if (period === "ultimos_30") {
    const start = new Date(now);
    start.setDate(start.getDate() - 29);
    return created >= start && created <= now;
  }
  if (period === "trimestre") {
    const start = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
    return created >= start && created <= now;
  }
  if (period === "ano") {
    const start = new Date(now.getFullYear(), 0, 1);
    return created >= start && created <= now;
  }
  return created.getMonth() === now.getMonth() && created.getFullYear() === now.getFullYear();
}

function brokersFromAttendances(list: Atendimento[]) {
  const byId = new Map<string, { id: string; nome: string; agencies: ("cordial" | "morar")[] }>();
  for (const a of list) {
    if (!a.corretorId || !a.corretorNome || byId.has(a.corretorId)) continue;
    byId.set(a.corretorId, { id: a.corretorId, nome: a.corretorNome, agencies: [] });
  }
  return [...byId.values()].sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"));
}

export function useAttendanceBrokers(enabled = true) {
  const user = useSession();
  return useQuery({
    queryKey: attendanceBrokersQueryKey(user?.id),
    queryFn: () => listAttendanceBrokers(),
    // The consulta-only profile cannot list the team; it filters by brokers already on the cards.
    enabled:
      enabled &&
      user?.perfil !== "meta_reviewer" &&
      canAccessModule(user, "atendimentos") &&
      user?.perfil !== "atendimentos_viewer",
    staleTime: 60_000,
  });
}

// The route and the dashboard shortcut must stop before the initial hand-off,
// welcome mail and agenda effects for every result except a fresh creation.
export function useAttendanceIntake() {
  const session = useSession();
  const client = useQueryClient();
  const navigate = useNavigate();
  const mutation = useMutation({
    mutationFn: (command: IntakeCommand) => createAttendance({ data: command }),
    retry: false,
    onSuccess: async (result) => {
      toast.dismiss("atendimento-save-error");
      if (result.kind === "needs_review") return;
      const open = () =>
        void navigate({
          to: "/atendimentos",
          search: (prev) => ({ ...prev, id: result.id, contato: result.eventId ?? undefined }),
          resetScroll: false,
        });
      if (result.kind === "contact_registered" || result.replayed || !result.atendimento) {
        const description = result.historicalOnly
          ? `${result.historicalOnly === 1 ? "Um imóvel ficou" : result.historicalOnly + " imóveis ficaram"} apenas no histórico. Libere uma vaga em Editar atendimento para vincular.`
          : undefined;
        toast.success(
          result.kind === "contact_registered"
            ? "Novo contato registrado no atendimento existente"
            : "Atendimento salvo.",
          {
            description,
            position: "top-center",
            duration: 10000,
            action: { label: "Abrir atendimento", onClick: open },
          },
        );
      }
      await Promise.all([
        client.invalidateQueries({ queryKey: attendanceListQueryKey(session?.id) }),
        client.invalidateQueries({ queryKey: attendanceHistoryQueryKey(result.id) }),
        client.invalidateQueries({
          queryKey: ["attendance-property-links", session?.id, session?.perfil, result.id],
        }),
        client.invalidateQueries({ queryKey: ["notifications"] }),
        ...(result.kind === "created"
          ? [client.invalidateQueries({ queryKey: ["equipe-performance"] })]
          : []),
      ]);
    },
  });
  return {
    isPending: mutation.isPending,
    submit: (input: AtendimentoCreateInput, submission?: ContactSubmission) => {
      if (!submission) throw new Error("Confira a busca de contatos e tente novamente.");
      return mutation.mutateAsync({ input, submission });
    },
  };
}
