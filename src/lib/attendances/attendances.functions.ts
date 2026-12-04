import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { z } from "zod";
import type {
  AttendancePropertyChanges,
  Atendimento,
  AtendimentoCreateInput,
  AtendimentoFinalidade,
  AtendimentoStageTransition,
  AtendimentoStatus,
  AtendimentoUltimaAcao,
  AtendimentoVisita,
  AtendimentoUpdatePatch,
  ContatoPreferencialAtendimento,
  DormitoriosAtendimento,
  ImobiliariaAtendimento,
  OrigemLeadAtendimento,
  PipelineStage,
  PrioridadeAtendimento,
  ProximoPassoAtendimento,
  TipoImovelInteresse,
} from "@/types/atendimento";
import {
  attendanceEventLabel,
  normalizeFonteProspeccao,
  statusToPipelineStage,
} from "@/types/atendimento";
import { mapCanonicalPropertyFields } from "@/lib/attendances/attendance-field-mapping";
import {
  openOwnedMatch,
  rankMatches,
  type ContactMatch,
} from "@/lib/attendances/duplicate-detection";
import { readAllAttendancePages } from "@/lib/attendances/read-all-pages";
import { assertAttendanceWriter } from "./read-only-guard";
import { linkedPropertyChangesSchema } from "./linked-property-selection";

type DbRow = {
  id: string;
  created_by: string;
  imobiliaria: string;
  cliente_id: string | null;
  cliente_nome: string;
  telefone: string;
  email: string | null;
  contato_preferencial: string;
  origem: string;
  fonte_prospeccao?: string | null;
  finalidade: string;
  tipo_imovel: string;
  dormitorios: string | null;
  bairro_interesse: string | null;
  orcamento_min: number | string | null;
  orcamento_max: number | string | null;
  imovel_id: string | null;
  imovel_ref?: string | null;
  imovel_codigo: string | null;
  imovel_descricao: string | null;
  imovel_endereco?: string | null;
  imovel_bairro?: string | null;
  imovel_cidade?: string | null;
  imovel_tipo?: string | null;
  imovel_valor?: number | string | null;
  interesse_descricao?: string | null;
  corretor_id: string | null;
  corretor_nome: string | null;
  prioridade: string;
  status: string;
  pipeline_stage: string | null;
  proximo_retorno: string | null;
  proximo_passo: string | null;
  observacoes: string | null;
  historico_inicial: string | null;
  motivo_perda: string | null;
  convertido_em_cliente: boolean;
  cliente_convertido_id: string | null;
  created_at: string;
  updated_at: string;
};

// Timing columns are intentionally absent. They are only available through
// management RPCs, never through the general attendance data path.
const ATTENDANCE_SAFE_COLUMNS =
  "id,created_by,imobiliaria,cliente_id,cliente_nome,telefone,email,contato_preferencial,origem,fonte_prospeccao,finalidade,tipo_imovel,dormitorios,bairro_interesse,orcamento_min,orcamento_max,imovel_id,imovel_ref,imovel_codigo,imovel_descricao,imovel_endereco,imovel_bairro,imovel_cidade,imovel_tipo,imovel_valor,interesse_descricao,corretor_id,corretor_nome,prioridade,status,pipeline_stage,proximo_retorno,proximo_passo,observacoes,historico_inicial,motivo_perda,convertido_em_cliente,cliente_convertido_id,created_at,updated_at";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const asUuid = (v?: string | null) => (v && UUID_RE.test(v) ? v : null);
const orNull = (v?: string | null) => (v && String(v).trim() ? String(v).trim() : null);
/** "a_definir" (opção "A definir" do formulário) significa "sem corretor". */
const normalizeBrokerId = (v?: string | null) => {
  const value = orNull(v);
  return !value || value === "a_definir" ? null : value;
};

/** Traduz erros do banco (gatilhos/RLS) em mensagens claras para o usuário. */
function friendlyAttendanceError(error: { code?: string; message?: string }): string {
  const message = error.message ?? "";
  if (message.includes("only management can assign"))
    return "Somente administração ou secretaria pode alterar o corretor responsável deste atendimento.";
  if (message.includes("actor is outside the attendance agency scope"))
    return "Você não tem acesso à imobiliária deste atendimento.";
  if (message.includes("broker is outside the attendance agency scope"))
    return "O corretor selecionado não atende a imobiliária escolhida.";
  if (message.includes("target is not an active broker"))
    return "O usuário selecionado não é um corretor ativo.";
  if (error.code === "42501" || message.toLowerCase().includes("row-level security"))
    return "Você não tem permissão para editar este atendimento.";
  return message || "Não foi possível salvar as alterações.";
}

const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const orUndef = <T>(v: T | null | undefined): T | undefined =>
  v === null || v === undefined ? undefined : v;

function rowToAtendimento(
  row: DbRow,
  lastStageTransition?: AtendimentoStageTransition,
  ultimaAcao?: AtendimentoUltimaAcao,
): Atendimento {
  const id = row.id;
  const criadoEm = row.created_at;
  const initial = row.historico_inicial?.trim();
  const canonicalProperty = mapCanonicalPropertyFields({
    propertyId: orUndef(row.imovel_ref) ?? orUndef(row.imovel_id),
    propertyCode: row.imovel_codigo,
    propertyTitle: row.imovel_descricao,
    interestDescription: row.interesse_descricao,
  });
  const imovelId = canonicalProperty.propertyId;
  const imovelDescricao = canonicalProperty.propertyTitle;
  return {
    id,
    clienteId: orUndef(row.cliente_id) ?? undefined,
    clienteNome: row.cliente_nome,
    telefone: row.telefone,
    email: orUndef(row.email) ?? undefined,
    contatoPreferencial: row.contato_preferencial as ContatoPreferencialAtendimento,
    origem: row.origem as OrigemLeadAtendimento,
    fonteProspeccao: normalizeFonteProspeccao(row.fonte_prospeccao),
    imobiliaria: row.imobiliaria as ImobiliariaAtendimento,
    corretorId: orUndef(row.corretor_id) ?? undefined,
    corretorNome: orUndef(row.corretor_nome) ?? undefined,
    finalidade: row.finalidade as AtendimentoFinalidade,
    tipoImovel: row.tipo_imovel as TipoImovelInteresse,
    dormitorios: (orUndef(row.dormitorios) as DormitoriosAtendimento | undefined) ?? undefined,
    bairroInteresse: orUndef(row.bairro_interesse) ?? undefined,
    orcamentoMin: row.orcamento_min !== null ? Number(row.orcamento_min) : undefined,
    orcamentoMax: row.orcamento_max !== null ? Number(row.orcamento_max) : undefined,
    imovelId,
    imovelCodigo: canonicalProperty.propertyCode,
    imovelDescricao,
    imovel:
      imovelId && imovelDescricao
        ? {
            id: imovelId,
            titulo: imovelDescricao,
            codigo: orUndef(row.imovel_codigo),
            endereco: orUndef(row.imovel_endereco),
            bairro: orUndef(row.imovel_bairro),
            cidade: orUndef(row.imovel_cidade),
            tipo: orUndef(row.imovel_tipo),
            valor:
              row.imovel_valor !== null && row.imovel_valor !== undefined
                ? Number(row.imovel_valor)
                : undefined,
          }
        : undefined,
    interesseDescricao: canonicalProperty.interestDescription,
    prioridade: row.prioridade as PrioridadeAtendimento,
    status: row.status as AtendimentoStatus,
    pipelineStage:
      (row.pipeline_stage as PipelineStage | null) ??
      statusToPipelineStage(row.status as AtendimentoStatus),
    lastStageTransition,
    ultimaAcao,
    proximoRetorno: orUndef(row.proximo_retorno) ?? undefined,
    proximoPasso: (orUndef(row.proximo_passo) as ProximoPassoAtendimento | undefined) ?? undefined,
    observacoes: orUndef(row.observacoes) ?? undefined,
    historicoInicial: orUndef(row.historico_inicial) ?? undefined,
    motivoPerda: orUndef(row.motivo_perda) ?? undefined,
    convertidoEmCliente: row.convertido_em_cliente,
    clienteConvertidoId: orUndef(row.cliente_convertido_id) ?? undefined,
    openedAt: null,
    criadoPorId: row.created_by,
    historico: [
      {
        id: `hist-${id}-1`,
        data: criadoEm,
        descricao: "Atendimento criado pelo formulário.",
        responsavelId: orUndef(row.corretor_id) ?? undefined,
        tipo: "criacao",
      },
      ...(initial
        ? [
            {
              id: `hist-${id}-2`,
              data: criadoEm,
              descricao: initial,
              responsavelId: orUndef(row.corretor_id) ?? undefined,
              tipo: "observacao" as const,
            },
          ]
        : []),
    ],
    criadoEm,
    atualizadoEm: row.updated_at,
  };
}

function inputToPayload(
  input: AtendimentoCreateInput,
  userId: string,
  options: { legacySchema?: boolean } = {},
) {
  const imovelRef = orNull(input.imovelId);
  const payload: Record<string, unknown> = {
    created_by: userId,
    imobiliaria: input.imobiliaria,
    cliente_id: asUuid(input.clienteId),
    cliente_nome: input.clienteNome.trim(),
    telefone: input.telefone.trim(),
    email: orNull(input.email),
    contato_preferencial: input.contatoPreferencial,
    origem: input.origem,
    fonte_prospeccao: normalizeFonteProspeccao(input.fonteProspeccao) ?? null,
    finalidade: input.finalidade,
    tipo_imovel: input.tipoImovel,
    dormitorios: orNull(input.dormitorios),
    bairro_interesse: orNull(input.bairroInteresse),
    orcamento_min: num(input.orcamentoMin),
    orcamento_max: num(input.orcamentoMax),
    imovel_id: asUuid(input.imovelId),
    imovel_codigo: orNull(input.imovelCodigo),
    imovel_descricao: imovelRef
      ? orNull(input.imovel?.titulo ?? input.imovelDescricao)
      : options.legacySchema
        ? orNull(input.interesseDescricao)
        : null,
    corretor_id: input.corretorId && input.corretorId !== "a_definir" ? input.corretorId : null,
    corretor_nome:
      input.corretorId && input.corretorId !== "a_definir" ? orNull(input.corretorNome) : null,
    prioridade: input.prioridade,
    status: input.status,
    pipeline_stage: input.pipelineStage ?? statusToPipelineStage(input.status),
    proximo_retorno: input.proximoRetorno ? new Date(input.proximoRetorno).toISOString() : null,
    proximo_passo: orNull(input.proximoPasso),
    observacoes: orNull(input.observacoes),
    historico_inicial: orNull(input.historicoInicial),
    motivo_perda: input.status === "perdido" ? orNull(input.motivoPerda) : null,
    convertido_em_cliente: Boolean(input.clienteId),
    cliente_convertido_id: asUuid(input.clienteId),
  };

  if (!options.legacySchema) {
    payload.imovel_ref = imovelRef;
    payload.interesse_descricao = orNull(input.interesseDescricao);
    payload.imovel_endereco = imovelRef ? orNull(input.imovel?.endereco) : null;
    payload.imovel_bairro = imovelRef ? orNull(input.imovel?.bairro) : null;
    payload.imovel_cidade = imovelRef ? orNull(input.imovel?.cidade) : null;
    payload.imovel_tipo = imovelRef ? orNull(input.imovel?.tipo) : null;
    payload.imovel_valor = imovelRef ? num(input.imovel?.valor) : null;
  }

  return payload;
}

function isExtendedAttendanceSchemaMissing(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  const message = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
  return (
    message.includes("imovel_ref") ||
    message.includes("interesse_descricao") ||
    message.includes("imovel_endereco") ||
    message.includes("imovel_valor")
  );
}

function validate(input: AtendimentoCreateInput) {
  if (!input.clienteNome?.trim()) throw new Error("Informe o nome do contato.");
  if (!input.telefone?.trim() || input.telefone.replace(/\D/g, "").length < 10)
    throw new Error("Informe um telefone válido.");
  if (!input.imobiliaria) throw new Error("Selecione a imobiliária.");
  if (!input.finalidade) throw new Error("Selecione a finalidade.");
  if (!input.tipoImovel) throw new Error("Selecione o tipo de imóvel.");
  if (!input.status) throw new Error("Selecione o status.");
  if (!input.prioridade) throw new Error("Selecione a prioridade.");
  if (
    typeof input.orcamentoMin === "number" &&
    typeof input.orcamentoMax === "number" &&
    input.orcamentoMin > input.orcamentoMax
  )
    throw new Error("Orçamento mínimo maior que o máximo.");
}

type StageHistoryRow = {
  attendance_id: string;
  actor_id: string | null;
  actor_name: string | null;
  previous_value: unknown;
  new_value: unknown;
  source: string | null;
  created_at: string;
};

function historyStage(value: unknown): PipelineStage | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const stage = (value as Record<string, unknown>).pipeline_stage;
  return typeof stage === "string" ? (stage as PipelineStage) : null;
}

function latestStageTransitions(rows: StageHistoryRow[]) {
  const result = new Map<string, AtendimentoStageTransition>();
  for (const row of rows) {
    if (result.has(row.attendance_id)) continue;
    const to = historyStage(row.new_value);
    if (!to) continue;
    result.set(row.attendance_id, {
      from: historyStage(row.previous_value),
      to,
      at: row.created_at,
      actorId: orUndef(row.actor_id),
      actorName: orUndef(row.actor_name),
      source: row.source ?? "trigger",
    });
  }
  return result;
}

type LastActionRow = {
  attendance_id: string;
  event_type: string;
  description: string | null;
  actor_name: string | null;
  created_at: string;
};

function latestActions(rows: LastActionRow[]) {
  const result = new Map<string, AtendimentoUltimaAcao>();
  for (const row of rows) {
    if (result.has(row.attendance_id)) continue;
    result.set(row.attendance_id, {
      tipo: row.event_type,
      descricao: row.description?.trim() || attendanceEventLabel(row.event_type),
      ator: orUndef(row.actor_name),
      em: row.created_at,
    });
  }
  return result;
}

function mapVisit(row: {
  event_id: string;
  imobiliaria: AtendimentoVisita["imobiliaria"];
  inicio: string;
  local: string | null;
}): AtendimentoVisita {
  return { id: row.event_id, imobiliaria: row.imobiliaria, inicio: row.inicio, local: row.local };
}

async function upcomingVisits(db: SupabaseClient<Database>, ids: string[]) {
  if (!ids.length) return new Map<string, AtendimentoVisita>();
  const { data, error } = await db.rpc("attendance_upcoming_visits", { p_ids: ids });
  if (error) throw new Error(error.message);
  return new Map(data.map((row) => [row.attendance_id, mapVisit(row)]));
}

export const getAttendanceVisitPlan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.uuid() }))
  .handler(async ({ data, context }) => {
    await assertAttendanceWriter(context);
    const { data: row, error } = await context.supabase
      .from("attendances")
      .select(ATTENDANCE_SAFE_COLUMNS)
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(friendlyAttendanceError(error));
    if (!row) throw new Error("Atendimento indisponível para edição.");
    const visits = await upcomingVisits(context.supabase, [data.id]);
    return { atendimento: rowToAtendimento(row as unknown as DbRow), visita: visits.get(data.id) ?? null };
  });

const visitCommand = z.object({
  id: z.uuid(),
  version: z.iso.datetime({ offset: true }),
  selection: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("reuse"),
      id: z.uuid(),
      inicio: z.iso.datetime({ offset: true }),
      local: z.string().nullable(),
    }),
    z.object({
      kind: z.literal("create"),
      requestId: z.uuid(),
      inicio: z.iso.datetime({ offset: true }),
      duracaoMin: z.int().min(15).multipleOf(15),
      local: z.string().trim(),
      observacoes: z.string().trim(),
    }),
  ]),
});
export type AttendanceVisitSelection = z.infer<typeof visitCommand>["selection"];

export const scheduleAttendanceVisit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(visitCommand)
  .handler(async ({ data, context }) => {
    await assertAttendanceWriter(context);
    const selection = data.selection;
    const { data: result, error } = await context.supabase
      .rpc("attendance_schedule_visit", {
        p_id: data.id,
        p_version: data.version,
        p_start: selection.inicio,
        p_location: selection.local ?? undefined,
        ...(selection.kind === "reuse"
          ? { p_existing_id: selection.id }
          : {
              p_request_id: selection.requestId,
              p_duration: selection.duracaoMin,
              p_notes: selection.observacoes,
            }),
      })
      .single();
    if (error) throw new Error(friendlyAttendanceError(error));
    return { visita: mapVisit(result), updatedAt: result.updated_at, created: result.created };
  });

/**
 * Busca pontual de um atendimento pelo id. Usada como rede de segurança quando
 * um link (notificação/e-mail) aponta para um atendimento que não está na lista
 * carregada em memória. Diferencia "sem permissão" de "não encontrado".
 */
export const getAttendanceById = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => {
    if (!asUuid(input?.id)) throw new Error("Identificador de atendimento inválido.");
    return { id: input.id };
  })
  .handler(
    async ({
      data,
      context,
    }): Promise<
      { status: "ok"; atendimento: Atendimento } | { status: "not_found" } | { status: "forbidden" }
    > => {
      const { data: row, error } = await context.supabase
        .from("attendances")
        .select(ATTENDANCE_SAFE_COLUMNS)
        .eq("id", data.id)
        .maybeSingle();
      if (error) {
        if (error.code === "42501" || error.message.toLowerCase().includes("row-level security")) {
          return { status: "forbidden" };
        }
        throw new Error(error.message);
      }
      if (!row) return { status: "not_found" };
      const atendimento = rowToAtendimento(row as unknown as DbRow);
      if (atendimento.pipelineStage === "visita") {
        const visits = await upcomingVisits(context.supabase, [atendimento.id]);
        atendimento.visita = visits.get(atendimento.id) ?? null;
      }
      return { status: "ok", atendimento };
    },
  );

export const listAttendances = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ data: isAdmin }, { data: isSecretaria }, { data: isViewer }] = await Promise.all([
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "secretaria" }),
      context.supabase.rpc("has_role", {
        _user_id: context.userId,
        _role: "atendimentos_viewer" as never,
      }),
    ]);
    const rows = await readAllAttendancePages<DbRow>(async (from, to) => {
      let query = context.supabase
        .from("attendances")
        .select(ATTENDANCE_SAFE_COLUMNS, { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });
      if (!isAdmin && !isSecretaria && !isViewer) {
        query = query.or(`created_by.eq.${context.userId},corretor_id.eq.${context.userId}`);
      }
      const page = await query.range(from, to);
      return { ...page, data: page.data as unknown as DbRow[] | null };
    });
    if (rows.length === 0) return [];

    // Bounded presentation summaries, never the complete individual history.
    // Batch IDs to keep IN URLs small even after loading more than one API page.
    const transitions = new Map<string, AtendimentoStageTransition>();
    const lastActions = new Map<string, AtendimentoUltimaAcao>();
    const visits = new Map<string, AtendimentoVisita>();
    for (let offset = 0; offset < rows.length; offset += 100) {
      const batch = rows.slice(offset, offset + 100);
      const ids = batch.map((row) => row.id);
      const visitIds = isViewer ? [] : batch.filter((row) => row.pipeline_stage === "visita" ||
        (!row.pipeline_stage && row.status === "visita_agendada")).map((row) => row.id);
      const [historyPage, lastPage, visitPage] = await Promise.all([
        context.supabase
          .from("attendance_history")
          .select(
            "attendance_id, actor_id, actor_name, previous_value, new_value, source, created_at",
          )
          .in("attendance_id", ids)
          .eq("event_type", "stage_change")
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(Math.min(Math.max(ids.length * 12, 100), 1000)),
        context.supabase
          .from("attendance_history")
          .select("attendance_id, event_type, description, actor_name, created_at")
          .in("attendance_id", ids)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(Math.min(Math.max(ids.length * 8, 100), 1500)),
        upcomingVisits(context.supabase, visitIds),
      ]);
      if (historyPage.error) throw new Error(historyPage.error.message);
      if (lastPage.error) throw new Error(lastPage.error.message);
      for (const [id, transition] of latestStageTransitions(
        (historyPage.data ?? []) as unknown as StageHistoryRow[],
      ))
        transitions.set(id, transition);
      for (const [id, action] of latestActions((lastPage.data ?? []) as unknown as LastActionRow[]))
        lastActions.set(id, action);
      for (const [id, visit] of visitPage) visits.set(id, visit);
    }

    return rows.map((row) => {
      const atendimento = rowToAtendimento(row, transitions.get(row.id), lastActions.get(row.id));
      if (!isViewer && atendimento.pipelineStage === "visita")
        atendimento.visita = visits.get(row.id) ?? null;
      return atendimento;
    });
  });

export type AttendanceBrokerOption = {
  id: string;
  nome: string;
  agencies: Array<"cordial" | "morar">;
};

export const listAttendanceBrokers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AttendanceBrokerOption[]> => {
    const { data, error } = await (
      context.supabase as unknown as {
        rpc: (
          name: "list_assignable_brokers",
          args: { _agency: null },
        ) => Promise<{
          data: Array<{ id: string; nome: string; agencies: string[] | null }> | null;
          error: { message: string } | null;
        }>;
      }
    ).rpc("list_assignable_brokers", { _agency: null });
    if (error) throw new Error(error.message);
    return (data ?? []).map((profile) => ({
      id: profile.id,
      nome: profile.nome,
      agencies: (profile.agencies ?? []).filter(
        (agency): agency is "cordial" | "morar" => agency === "cordial" || agency === "morar",
      ),
    }));
  });

async function saveWithProperties(
  db: SupabaseClient<Database>,
  id: string | null,
  fields: Record<string, unknown>,
  selection: AttendancePropertyChanges,
) {
  const input = linkedPropertyChangesSchema.parse(selection);
  // The database derives the principal fields from the canonical property.
  const editable = Object.fromEntries(
    Object.entries(fields).filter(([key]) => key !== "created_by" && !key.startsWith("imovel_")),
  );
  const { data, error } = await db.rpc("attendance_save_with_linked_properties", {
    p_id: id as string,
    p_fields: editable as Json,
    p_expected: input.expected,
    p_order: input.order,
    p_version: input.version as string,
  });
  if (error) throw new Error(friendlyAttendanceError(error));
  return rowToAtendimento(data as unknown as DbRow);
}

export const createAttendance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: AtendimentoCreateInput) => d)
  .handler(async ({ data, context }) => {
    await assertAttendanceWriter(context);
    validate(data);
    // Corretor comum não pode assumir, por cadastro novo, lead aberto de outro corretor.
    const [isAdmin, isSecretaria] = await Promise.all([
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "secretaria" }),
    ]);
    if (!isAdmin.data && !isSecretaria.data) {
      const owned = openOwnedMatch(
        await lookupContactMatches(context.supabase as never, {
          phone: data.telefone,
          email: data.email,
        }),
      );
      if (owned && owned.corretorId !== context.userId) {
        throw new Error(
          `Este cliente já está em atendimento com ${owned.corretorNome ?? "outro corretor"}. Fale com a secretaria para reatribuir.`,
        );
      }
    }
    if (data.imoveisVinculados) {
      return saveWithProperties(context.supabase, null, inputToPayload(data, context.userId), data.imoveisVinculados);
    }
    let { data: inserted, error } = await context.supabase
      .from("attendances")
      .insert(inputToPayload(data, context.userId) as never)
      .select(ATTENDANCE_SAFE_COLUMNS)
      .single();
    if (isExtendedAttendanceSchemaMissing(error)) {
      const legacyResult = await context.supabase
        .from("attendances")
        .insert(inputToPayload(data, context.userId, { legacySchema: true }) as never)
        .select(ATTENDANCE_SAFE_COLUMNS)
        .single();
      inserted = legacyResult.data;
      error = legacyResult.error;
    }
    if (error) throw new Error(error.message);
    return rowToAtendimento(inserted as unknown as DbRow);
  });

type UpdateInput = {
  id: string;
  patch: AtendimentoUpdatePatch;
};

export const updateAttendance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: UpdateInput) => d)
  .handler(async ({ data, context }) => {
    await assertAttendanceWriter(context);
    const patch: Record<string, unknown> = {};
    const p = data.patch;
    if (p.clienteId !== undefined) patch.cliente_id = asUuid(p.clienteId);
    if (p.clienteNome !== undefined) patch.cliente_nome = p.clienteNome.trim();
    if (p.telefone !== undefined) patch.telefone = p.telefone.trim();
    if (p.email !== undefined) patch.email = orNull(p.email);
    if (p.contatoPreferencial !== undefined) patch.contato_preferencial = p.contatoPreferencial;
    if (p.origem !== undefined) patch.origem = p.origem;
    if (p.fonteProspeccao !== undefined)
      patch.fonte_prospeccao = normalizeFonteProspeccao(p.fonteProspeccao) ?? null;
    if (p.imobiliaria !== undefined) patch.imobiliaria = p.imobiliaria;
    if (p.finalidade !== undefined) patch.finalidade = p.finalidade;
    if (p.tipoImovel !== undefined) patch.tipo_imovel = p.tipoImovel;
    if (p.dormitorios !== undefined) patch.dormitorios = orNull(p.dormitorios);
    if (p.bairroInteresse !== undefined) patch.bairro_interesse = orNull(p.bairroInteresse);
    if (p.orcamentoMin !== undefined) patch.orcamento_min = num(p.orcamentoMin);
    if (p.orcamentoMax !== undefined) patch.orcamento_max = num(p.orcamentoMax);
    if (p.status !== undefined) patch.status = p.status;
    if (p.pipelineStage !== undefined) patch.pipeline_stage = p.pipelineStage;
    if (p.prioridade !== undefined) patch.prioridade = p.prioridade;
    if (p.convertidoEmCliente !== undefined) patch.convertido_em_cliente = p.convertidoEmCliente;
    if (p.clienteConvertidoId !== undefined)
      patch.cliente_convertido_id = asUuid(p.clienteConvertidoId ?? undefined);
    if (p.motivoPerda !== undefined) patch.motivo_perda = orNull(p.motivoPerda);
    if (p.observacoes !== undefined) patch.observacoes = orNull(p.observacoes);
    if (p.proximoRetorno !== undefined)
      patch.proximo_retorno = p.proximoRetorno ? new Date(p.proximoRetorno).toISOString() : null;
    if (p.proximoPasso !== undefined) patch.proximo_passo = orNull(p.proximoPasso);
    if (p.corretorId !== undefined) patch.corretor_id = normalizeBrokerId(p.corretorId);
    if (p.corretorNome !== undefined) patch.corretor_nome = orNull(p.corretorNome);
    if (p.historicoInicial !== undefined) patch.historico_inicial = orNull(p.historicoInicial);

    const hasPropertyPatch =
      p.imovelId !== undefined ||
      p.imovel !== undefined ||
      p.imovelCodigo !== undefined ||
      p.imovelDescricao !== undefined;
    if (hasPropertyPatch) {
      const propertyRef = orNull(p.imovelId);
      patch.imovel_id = asUuid(p.imovelId);
      patch.imovel_ref = propertyRef;
      patch.imovel_codigo = propertyRef ? orNull(p.imovel?.codigo ?? p.imovelCodigo) : null;
      patch.imovel_descricao = propertyRef ? orNull(p.imovel?.titulo ?? p.imovelDescricao) : null;
      patch.imovel_endereco = propertyRef ? orNull(p.imovel?.endereco) : null;
      patch.imovel_bairro = propertyRef ? orNull(p.imovel?.bairro) : null;
      patch.imovel_cidade = propertyRef ? orNull(p.imovel?.cidade) : null;
      patch.imovel_tipo = propertyRef ? orNull(p.imovel?.tipo) : null;
      patch.imovel_valor = propertyRef ? num(p.imovel?.valor) : null;
    }
    if (p.interesseDescricao !== undefined)
      patch.interesse_descricao = orNull(p.interesseDescricao);

    // Remove corretor/imobiliária do patch quando não mudaram: o gatilho de
    // atribuição do banco só permite reatribuição por admin/secretaria e
    // dispara mesmo em reenvio do mesmo valor.
    const { data: currentRow } = await context.supabase
      .from("attendances")
      .select("corretor_id, imobiliaria, corretor_nome")
      .eq("id", data.id)
      .maybeSingle();
    if (currentRow) {
      const current = currentRow as unknown as {
        corretor_id: string | null;
        imobiliaria: string | null;
        corretor_nome: string | null;
      };
      if ("corretor_id" in patch && (patch.corretor_id ?? null) === (current.corretor_id ?? null)) {
        delete patch.corretor_id;
        if ((patch.corretor_nome ?? null) === (current.corretor_nome ?? null))
          delete patch.corretor_nome;
      }
      if ("imobiliaria" in patch && patch.imobiliaria === current.imobiliaria) {
        delete patch.imobiliaria;
      }
    }

    if (p.imoveisVinculados) return saveWithProperties(context.supabase, data.id, patch, p.imoveisVinculados);
    if (Object.keys(patch).length === 0) {
      const { data: unchanged, error: unchangedError } = await context.supabase
        .from("attendances")
        .select(ATTENDANCE_SAFE_COLUMNS)
        .eq("id", data.id)
        .single();
      if (unchangedError) throw new Error(friendlyAttendanceError(unchangedError));
      return rowToAtendimento(unchanged as unknown as DbRow);
    }

    let { data: updated, error } = await context.supabase

      .from("attendances")
      .update(patch as never)
      .eq("id", data.id)
      .select(ATTENDANCE_SAFE_COLUMNS)
      .single();
    if (isExtendedAttendanceSchemaMissing(error)) {
      const legacyPatch = { ...patch };
      delete legacyPatch.imovel_ref;
      delete legacyPatch.interesse_descricao;
      delete legacyPatch.imovel_endereco;
      delete legacyPatch.imovel_bairro;
      delete legacyPatch.imovel_cidade;
      delete legacyPatch.imovel_tipo;
      delete legacyPatch.imovel_valor;
      if (!orNull(p.imovelId) && p.interesseDescricao !== undefined) {
        legacyPatch.imovel_descricao = orNull(p.interesseDescricao);
      }
      const legacyResult = await context.supabase
        .from("attendances")
        .update(legacyPatch as never)
        .eq("id", data.id)
        .select(ATTENDANCE_SAFE_COLUMNS)
        .single();
      updated = legacyResult.data;
      error = legacyResult.error;
    }
    if (error) throw new Error(friendlyAttendanceError(error));

    return rowToAtendimento(updated as unknown as DbRow);
  });

type TransitionStageInput = {
  id: string;
  to: PipelineStage;
};

export const transitionAttendanceStage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: TransitionStageInput) => d)
  .handler(async ({ data, context }) => {
    await assertAttendanceWriter(context);
    const { data: current, error: currentError } = await context.supabase
      .from("attendances")
      .select(ATTENDANCE_SAFE_COLUMNS)
      .eq("id", data.id)
      .single();
    if (currentError) throw new Error(currentError.message);

    const currentRow = current as unknown as DbRow;
    const from =
      (currentRow.pipeline_stage as PipelineStage | null) ??
      statusToPipelineStage(currentRow.status as AtendimentoStatus);
    if (from === data.to) return rowToAtendimento(currentRow);

    const { data: updated, error } = await context.supabase
      .from("attendances")
      .update({ pipeline_stage: data.to } as never)
      .eq("id", data.id)
      .eq("pipeline_stage", from)
      .select(ATTENDANCE_SAFE_COLUMNS)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (updated) return rowToAtendimento(updated as unknown as DbRow);

    const { data: latest, error: latestError } = await context.supabase
      .from("attendances")
      .select(ATTENDANCE_SAFE_COLUMNS)
      .eq("id", data.id)
      .single();
    if (latestError) throw new Error(latestError.message);
    const latestRow = latest as unknown as DbRow;
    if (latestRow.pipeline_stage === data.to) return rowToAtendimento(latestRow);
    throw new Error(
      "A etapa foi alterada por outra pessoa. Os dados foram atualizados; tente novamente.",
    );
  });

export const deleteAttendance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    await assertAttendanceWriter(context);
    const { error } = await context.supabase.from("attendances").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue };

export type AttendanceHistoryEvent = {
  id: string;
  attendanceId: string;
  clientId: string | null;
  eventType: string;
  actorId: string | null;
  actorName: string | null;
  description: string | null;
  previousValue: JsonValue;
  newValue: JsonValue;
  metadata: JsonValue;
  source: string;
  createdAt: string;
};

export const listAttendanceHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { attendanceId: string }) => d)
  .handler(async ({ data, context }): Promise<AttendanceHistoryEvent[]> => {
    const rows = await readAllAttendancePages((from, to) =>
      context.supabase
        .from("attendance_history")
        .select("*", { count: "exact" })
        .eq("attendance_id", data.attendanceId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, to),
    );
    return rows.map((r) => ({
      id: r.id as string,
      attendanceId: r.attendance_id as string,
      clientId: (r.client_id as string | null) ?? null,
      eventType: r.event_type as string,
      actorId: (r.actor_id as string | null) ?? null,
      actorName: (r.actor_name as string | null) ?? null,
      description: (r.description as string | null) ?? null,
      previousValue: (r.previous_value as JsonValue) ?? null,
      newValue: (r.new_value as JsonValue) ?? null,
      metadata: (r.metadata as JsonValue) ?? null,
      source: (r.source as string) ?? "trigger",
      createdAt: r.created_at as string,
    }));
  });

export const addAttendanceNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { attendanceId: string; texto: string }) => d)
  .handler(async ({ data, context }) => {
    await assertAttendanceWriter(context);
    const { error } = await (
      context.supabase as unknown as {
        rpc: (
          fn: string,
          args: Record<string, unknown>,
        ) => Promise<{ error: { message: string } | null }>;
      }
    ).rpc("attendance_add_note", { _attendance_id: data.attendanceId, _texto: data.texto });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const digits = (s: string) => s.replace(/\D+/g, "");

export const findClientByContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { phone?: string; email?: string; document?: string }) => d)
  .handler(async ({ data, context }) => {
    await assertAttendanceWriter(context);
    const matches = await lookupContactMatches(context.supabase as never, data);
    return matches
      .filter((m) => m.source === "client")
      .slice(0, 5)
      .map((m) => ({ id: m.id, fullName: m.clienteNome, phone: m.telefone, email: m.email }));
  });

type MatchRpcRow = {
  source: string;
  id: string;
  cliente_nome: string;
  telefone: string | null;
  email: string | null;
  corretor_id: string | null;
  corretor_nome: string | null;
  status: string | null;
  pipeline_stage: string | null;
  imobiliaria: string | null;
  created_at: string;
  updated_at: string;
};

async function lookupContactMatches(
  supabase: {
    rpc: (
      fn: never,
      args: never,
    ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
  },
  input: { phone?: string; email?: string; document?: string },
): Promise<ContactMatch[]> {
  const phone = input.phone ? digits(input.phone) : "";
  const email = input.email?.trim().toLowerCase() ?? "";
  const doc = input.document ? digits(input.document) : "";
  if (phone.length < 8 && !email && doc.length < 11) return [];
  const { data, error } = await supabase.rpc(
    "find_attendance_contact_matches" as never,
    { _phone: phone || null, _email: email || null, _document: doc || null } as never,
  );
  if (error) throw new Error(error.message);
  return ((data ?? []) as MatchRpcRow[]).map((r) => ({
    source: r.source === "client" ? "client" : "attendance",
    id: r.id,
    clienteNome: r.cliente_nome,
    telefone: r.telefone ?? "",
    email: r.email,
    corretorId: r.corretor_id,
    corretorNome: r.corretor_nome,
    status: r.status,
    pipelineStage: r.pipeline_stage,
    imobiliaria: r.imobiliaria,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

/** Detecta cliente já cadastrado (atendimentos + clientes) pelo telefone/e-mail/documento. */
export const findExistingAttendanceByContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { phone?: string; email?: string; document?: string }) => d)
  .handler(async ({ data, context }) => {
    await assertAttendanceWriter(context);
    const matches = await lookupContactMatches(context.supabase as never, data);
    return rankMatches(matches, 20);
  });
