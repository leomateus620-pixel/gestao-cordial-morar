import {
  contactHint,
  parseResolution,
  receiptSchema,
  type IntakeCommand,
  type ContactIdentity,
} from "../../src/lib/attendances/contact";
import { contactPayload } from "../../src/lib/attendances/contact-payload";
import type {
  Atendimento,
  AtendimentoCreateInput,
  AtendimentoUpdatePatch,
  AttendancePropertyChoice,
  AtendimentoVisita,
  PipelineStage,
} from "../../src/types/atendimento";
import type {
  AttendanceHistoryEvent,
  AttendanceVisitSelection,
} from "../../src/lib/attendances/attendances.functions";

const params = new URLSearchParams(location.search);
const simulatedDb = params.get("scenario") === "contact";
async function queryFixture<T>(action: string, value?: unknown): Promise<T> {
  const result = await fetch("/qa/contact", {
    method: "POST",
    body: JSON.stringify({ action, value }),
  });
  if (!result.ok) throw new Error("Falha de conexão simulada. Revise e tente novamente.");
  return result.json();
}
const brokerId = "20000000-0000-4000-8000-000000000001";
const secondBrokerId = "20000000-0000-4000-8000-000000000002";
const countParam = Number(params.get("count") ?? 40);
const firstCount = Number.isFinite(countParam) ? Math.max(0, Math.min(5000, countParam)) : 40;
const names = [
  "Mariana Almeida",
  "Pedro Henrique",
  "Ana Carolina Ferreira",
  "Lucas Oliveira",
  "Beatriz Santos",
  "Rafael Costa",
  "Juliana Martins",
  "Gustavo Lima",
  "Camila Ribeiro",
  "Felipe Rodrigues",
  "Isabela Souza",
  "Bruno Carvalho",
  "Fernanda Gomes",
  "Thiago Rocha",
  "Larissa Melo",
  "Diego Barbosa",
];
const stages: Array<[PipelineStage, number]> = [
  ["primeiro_contato", firstCount],
  ["apresentando_solucao", 15],
  ["visita", 3],
  ["proposta", 1],
  ["fechamento", 2],
  ["perdido", 2],
  ["em_espera", 2],
];
let serial = 0;
let rows: Atendimento[] =
  params.get("scenario") === "empty"
    ? []
    : stages.flatMap(([stage, count]) =>
        Array.from({ length: count }, (_, index): Atendimento => {
          serial += 1;
          const id = `10000000-0000-4000-8000-${String(serial).padStart(12, "0")}`;
          const followUp =
            index % 5 === 0
              ? undefined
              : new Date(Date.now() + ((index % 5) - 2) * 86_400_000).toISOString();
          return {
            id,
            clienteId: index < 6 ? "30000000-0000-4000-8000-000000000001" : undefined,
            clienteNome:
              index === 14
                ? "Maria Eduarda de Albuquerque e Vasconcelos Pereira da Silva"
                : index === 24
                  ? "NomeExtensoSemEspaçosParaVerificarQuebraDeLinhaCorretaNoCardCompacto"
                  : `${names[index % names.length]}${index >= names.length ? ` ${Math.floor(index / names.length) + 1}` : ""}`,
            telefone: index % 7 === 0 ? "" : `1199000${String(serial).padStart(4, "0")}`,
            email: `contato${serial}@example.test`,
            contatoPreferencial: "whatsapp",
            origem: "site",
            fonteProspeccao: "lead_imobiliaria",
            imobiliaria: index % 3 === 0 ? "morar" : "cordial",
            corretorId: index % 6 === 0 ? undefined : index % 2 === 0 ? brokerId : secondBrokerId,
            corretorNome:
              index % 6 === 0 ? undefined : index % 2 === 0 ? "Ana Ribeiro" : "Carlos Mendes",
            finalidade: "compra",
            tipoImovel: index % 3 === 0 ? "casa" : "apartamento",
            bairroInteresse: index % 2 === 0 ? "Centro" : "Jardim América",
            prioridade: "media",
            status:
              stage === "perdido"
                ? "perdido"
                : stage === "fechamento"
                  ? "fechado"
                  : "em_atendimento",
            pipelineStage: stage,
            proximoRetorno: followUp,
            proximoPasso: "enviar_opcoes",
            ultimaAcao:
              index % 4 === 0
                ? undefined
                : {
                    tipo: "note",
                    descricao:
                      index % 3 === 0
                        ? "Cliente recebeu as opções e pediu uma nova seleção de imóveis com varanda e duas vagas."
                        : "Conversa sobre preferências e próximos imóveis para apresentar.",
                    ator: "Pessoa de teste",
                    em: "2026-10-28T12:00:00Z",
                  },
            motivoPerda: stage === "perdido" ? "Cliente adiou a compra." : undefined,
            observacoes: "Contato fictício exclusivo da prévia de desenvolvimento.",
            historicoInicial: "Interesse informado pelo contato na primeira conversa.",
            historico: [],
            criadoPorId: brokerId,
            criadoEm: new Date(Date.UTC(2026, 9, 1 + (index % 27), 12)).toISOString(),
            atualizadoEm: new Date(Date.UTC(2026, 9, 28, 12, index % 60)).toISOString(),
          };
        }),
      );
// Keep the requested 40/15 sale counts exact. Rental records form a separate
// authorized fixture subset, as the canonical domain excludes legacy `ambos`.
rows = rows.concat(
  rows.slice(0, 5).map((item, index) => ({
    ...item,
    id: `11000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    clienteNome: `Locação · ${names[index]}`,
    finalidade: "aluguel" as const,
    pipelineStage: "primeiro_contato" as const,
  })),
);

if (params.get("scenario") === "audit") {
  const template = rows;
  let index = 0;
  rows = (["compra", "aluguel"] as const).flatMap((finalidade, branch) =>
    stages.flatMap(([stage], s) =>
      Array.from(
        { length: (branch ? [73, 93, 7, 2, 2, 23, 5] : [151, 184, 17, 6, 10, 60, 8])[s] },
        (_, i) => {
          const record = template[index++ % template.length];
          const overdue = i < (branch ? [0, 9, 3, 1, 0, 0, 0] : [8, 32, 11, 4, 0, 0, 0])[s];
          return {
            ...record,
            id: "11000000-0000-4000-8000-" + String(index).padStart(12, "0"),
            finalidade,
            pipelineStage: stage,
            clienteNome:
              i === 6
                ? "Maria Eduarda de Albuquerque e Vasconcelos Pereira da Silva"
                : names[(i + 3 * s) % names.length],
            status: stage === "perdido" ? ("perdido" as const) : ("em_atendimento" as const),
            telefone: i === 5 ? "" : "1199000" + String(index).padStart(4, "0"),
            email: "contato" + index + "@example.test",
            clienteId: undefined,
            proximoPasso: stage === "visita" ? ("agendar_visita" as const) : record.proximoPasso,
            proximoRetorno:
              overdue || i % 4 === 2
                ? new Date(Date.now() + (overdue ? -1 - i : 1) * 86400000).toISOString()
                : undefined,
            visita: null,
            motivoPerda: stage === "perdido" ? "Compra adiada" : undefined,
          };
        },
      ),
    ),
  );
}
if (params.has("forwarded")) {
  // Old registrations at the end of each portfolio, just assigned to the same broker.
  for (const finalidade of ["compra", "aluguel"] as const) {
    const firstContacts = rows.filter(
      (row) => row.finalidade === finalidade && row.pipelineStage === "primeiro_contato",
    );
    firstContacts.slice(-2).forEach((row, i) => {
      row.corretorId = brokerId;
      row.corretorNome = "Ana Ribeiro";
      row.imobiliaria = i ? "morar" : "cordial";
      row.clienteNome = i ? "Davi Moreira" : "Laura Nunes";
      row.criadoEm = i ? "2026-08-12T12:35:00Z" : "2026-09-20T16:10:00Z";
      row.encaminhadoEm = i ? "2026-12-12T13:01:00Z" : "2026-12-12T13:00:00Z";
      row.proximoRetorno = undefined;
    });
  }
}
const visitScenario = params.get("scenario") === "visitas";
const propertyScenario = params.get("scenario") === "imoveis";
const visitKey = `qa:atendimento-visitas:${params.get("run") ?? "base"}`;
if (visitScenario) {
  const [first, second] = rows;
  const propertyId = "40000000-0000-4000-8000-000000000000";
  first.telefone = "55988888888";
  first.imovelId = propertyId;
  first.imovel = { id: propertyId, titulo: "Casa da visita", codigo: "1455" };
  second.visita = {
    id: "50000000-0000-4000-8000-000000000001",
    imobiliaria: second.imobiliaria,
    inicio: new Date(Date.now() + 86_400_000).toISOString(),
    local: "Plantão",
  };
  for (const row of rows) if (row.pipelineStage === "visita") row.visita = null;
  const stored = sessionStorage.getItem(visitKey);
  if (stored) rows = JSON.parse(stored) as Atendimento[];
}

export const fixtureMetrics = {
  lists: 0,
  histories: 0,
  firstOpens: 0,
  mutations: 0,
  emails: 0,
  agenda: 0,
};
function changed() {
  window.dispatchEvent(new Event("attendance-fixture-change"));
}
function checkAccess() {
  if (params.get("role") === "meta_reviewer")
    throw new Error("Acesso a Atendimentos indisponível para este perfil.");
}
function checkWriteAccess() {
  checkAccess();
  if (params.get("role") === "atendimentos_viewer")
    throw new Error("Perfil somente de consulta: não é possível alterar atendimentos.");
}
function visibleRows() {
  const role = params.get("role");
  const scoped = role === "corretor" ? rows.filter((item) => item.corretorId === brokerId) : rows;
  if (role === "atendimentos_viewer") {
    return scoped.map((item) => ({ ...item, visita: undefined }));
  }
  return scoped;
}
let failList = params.get("state") === "error";
export function failNextList() {
  failList = true;
}
export async function listAttendances() {
  fixtureMetrics.lists += 1;
  changed();
  checkAccess();
  await new Promise((resolve) =>
    setTimeout(
      resolve,
      params.get("state") === "loading" && fixtureMetrics.lists === 1 ? 4500 : 180,
    ),
  );
  if (failList) {
    failList = false;
    throw new Error("Falha sintética de conexão. Tente novamente.");
  }
  if (simulatedDb) rows = await queryFixture<Atendimento[]>("list");
  return structuredClone(visibleRows());
}
export async function getAttendanceById({ data }: { data: { id: string } }) {
  checkAccess();
  const atendimento = visibleRows().find((item) => item.id === data.id);
  return atendimento
    ? { status: "ok", atendimento: structuredClone(atendimento) }
    : { status: "not_found" };
}
export async function getAttendanceVisitPlan({ data }: { data: { id: string } }) {
  checkAccess();
  const atendimento = visibleRows().find((row) => row.id === data.id);
  if (!atendimento) throw new Error("Atendimento indisponível para edição.");
  return { atendimento: structuredClone(atendimento), visita: atendimento.visita ?? null };
}

export async function scheduleAttendanceVisit({
  data,
}: {
  data: { id: string; version: string; selection: AttendanceVisitSelection };
}) {
  await new Promise((resolve) => setTimeout(resolve, 450));
  checkWriteAccess();
  if (params.get("state") === "mutation-error")
    throw new Error("Falha sintética ao salvar a visita.");
  const row = rows.find((item) => item.id === data.id);
  if (!row || row.atualizadoEm !== data.version) throw new Error("O atendimento mudou.");
  const selection = data.selection;
  const visit: AtendimentoVisita = row.visita ?? {
    id: selection.kind === "create" ? selection.requestId : selection.id,
    imobiliaria: row.imobiliaria,
    inicio: selection.inicio,
    local: selection.local,
  };
  const created = !row.visita;
  row.visita = visit;
  row.pipelineStage = "visita";
  row.status = "visita_agendada";
  row.proximoRetorno = visit.inicio;
  row.proximoPasso = "agendar_visita";
  row.atualizadoEm = new Date().toISOString();
  if (visitScenario) sessionStorage.setItem(visitKey, JSON.stringify(rows));
  auditEvent(row, "Compromisso sintético confirmado na Agenda");
  fixtureMetrics.mutations += 1;
  changed();
  return { visita: visit, updatedAt: row.atualizadoEm, created };
}
export async function listAttendanceBrokers() {
  if (simulatedDb) return queryFixture("brokers");
  return [
    { id: brokerId, nome: "Ana Ribeiro", agencies: ["cordial", "morar"] },
    { id: secondBrokerId, nome: "Carlos Mendes", agencies: ["cordial", "morar"] },
  ];
}
const extraHistory = new Map<string, AttendanceHistoryEvent[]>();
// Opt in per browser context. Other fixtures keep their fresh-on-navigation contract.
const auditStore =
  params.get("scenario") === "audit" && params.has("persist")
    ? "qa:auditoria:" + params.get("run")
    : null;
const savedAudit = auditStore && sessionStorage.getItem(auditStore);
if (savedAudit) {
  const saved = JSON.parse(savedAudit) as {
    rows: Atendimento[];
    history: [string, AttendanceHistoryEvent[]][];
  };
  rows = saved.rows;
  for (const [id, history] of saved.history) extraHistory.set(id, history);
}
function auditEvent(row: Atendimento, description: string, eventType = "stage_change") {
  if (!auditStore) return;
  extraHistory.set(row.id, [
    {
      id: crypto.randomUUID(),
      attendanceId: row.id,
      clientId: null,
      eventType,
      actorId: brokerId,
      actorName: "Equipe de teste",
      description,
      previousValue: null,
      newValue: eventType === "next_action" ? (row.proximoRetorno ?? null) : row.pipelineStage,
      metadata: {},
      source: "preview",
      createdAt: row.atualizadoEm,
    },
    ...(extraHistory.get(row.id) ?? []),
  ]);
  sessionStorage.setItem(auditStore, JSON.stringify({ rows, history: [...extraHistory] }));
}
let failMove = params.has("failMove");

export async function listAttendanceHistory({ data }: { data: { attendanceId: string } }) {
  fixtureMetrics.histories += 1;
  changed();
  checkAccess();
  if (simulatedDb) return queryFixture<AttendanceHistoryEvent[]>("history", data.attendanceId);
  const initial: AttendanceHistoryEvent = {
    id: `${data.attendanceId}-history`,
    attendanceId: data.attendanceId,
    clientId: null,
    eventType: "created",
    actorId: brokerId,
    actorName: "Pessoa de teste",
    description:
      "Atendimento fictício criado para validar a ficha. Este evento pertence ao histórico individual.",
    previousValue: null,
    newValue: null,
    metadata: {},
    source: "preview",
    createdAt: "2026-10-01T12:00:00Z",
  };
  return [...(extraHistory.get(data.attendanceId) ?? []), initial];
}
export async function markAttendanceFirstOpened() {
  fixtureMetrics.firstOpens += 1;
  changed();
  return { ok: true, noop: true };
}
export async function updateAttendance({
  data,
}: {
  data: { id: string; patch: AtendimentoUpdatePatch };
}) {
  checkWriteAccess();
  await new Promise((resolve) => setTimeout(resolve, 450));
  if (params.get("state") === "mutation-error")
    throw new Error("Falha sintética: alteração não salva.");
  const row = rows.find((item) => item.id === data.id);
  if (!row) throw new Error("Atendimento não encontrado.");
  storeTestLinks(row, data.patch.imoveisVinculados);
  Object.assign(row, data.patch, { atualizadoEm: new Date().toISOString() });
  if (data.patch.proximoRetorno)
    auditEvent(row, "Próximo retorno atualizado no ambiente isolado", "next_action");
  persistPropertyFixture();
  fixtureMetrics.mutations += 1;
  changed();
  return structuredClone(row);
}
export async function transitionAttendanceStage({
  data,
}: {
  data: { id: string; to: PipelineStage };
}) {
  if (failMove) {
    failMove = false;
    await new Promise((resolve) => setTimeout(resolve, 250));
    throw new Error("Falha sintética no servidor. Tente novamente.");
  }
  const result = await updateAttendance({
    data: { id: data.id, patch: { pipelineStage: data.to } },
  });
  auditEvent(result, "Mudança de etapa confirmada no ambiente isolado");
  return result;
}
export async function addAttendanceNote({
  data,
}: {
  data: { attendanceId: string; texto: string };
}) {
  checkWriteAccess();
  extraHistory.set(data.attendanceId, [
    {
      id: crypto.randomUUID(),
      attendanceId: data.attendanceId,
      clientId: null,
      eventType: "note",
      actorId: brokerId,
      actorName: "Pessoa de teste",
      description: data.texto,
      previousValue: null,
      newValue: null,
      metadata: {},
      source: "preview",
      createdAt: new Date().toISOString(),
    },
    ...(extraHistory.get(data.attendanceId) ?? []),
  ]);
  fixtureMetrics.mutations += 1;
  changed();
  return { ok: true };
}
export async function createAttendance({ data: command }: { data: IntakeCommand }) {
  checkWriteAccess();
  const data = command.input;
  if (simulatedDb) {
    const result = receiptSchema.parse(await queryFixture("record", contactPayload(command)));
    if (result.kind === "needs_review") return result;
    rows = await queryFixture<Atendimento[]>("list");
    fixtureMetrics.mutations++;
    return {
      ...result,
      atendimento: result.kind === "created" ? rows.find((a) => a.id === result.id) : undefined,
    };
  }
  const row: Atendimento = {
    ...data,
    id: crypto.randomUUID(),
    historico: [],
    criadoEm: new Date().toISOString(),
    atualizadoEm: new Date().toISOString(),
  };
  storeTestLinks(row, data.imoveisVinculados);
  rows = [row, ...rows];
  persistPropertyFixture();
  fixtureMetrics.mutations += 1;
  changed();
  return {
    kind: "created",
    id: row.id,
    atendimento: structuredClone(row),
    replayed: false,
    historicalOnly: 0,
    eventId: null,
  };
}
export async function deleteAttendance({ data }: { data: { id: string } }) {
  checkWriteAccess();
  rows = rows.filter((item) => item.id !== data.id);
  return true;
}
export async function findClientByContact() {
  return [];
}
export async function findExistingAttendanceByContact({ data }: { data: ContactIdentity }) {
  return simulatedDb
    ? parseResolution(await queryFixture("preview", contactHint(data)))
    : { kind: "none", token: "0".repeat(64), candidates: [], clients: [] };
}
export async function createClient() {
  return { id: crypto.randomUUID() };
}
export async function listClients() {
  return [];
}
export async function updateClient() {
  return {};
}
export async function deleteClient() {
  return true;
}
export async function sendBrokerAssignmentEmail() {
  fixtureMetrics.emails++;
  return { status: "skipped" };
}
export async function sendFirstAttendanceEmail() {
  fixtureMetrics.emails++;
  return { status: "skipped", reason: "no_email" };
}
export async function upsertAgendaEvent({ data }: { data: unknown }) {
  fixtureMetrics.agenda++;
  return data;
}
export async function listAgendaEvents() {
  return [];
}
export async function softDeleteAgendaEvent() {
  return true;
}
export async function completeAgendaEvent() {
  return true;
}
export async function convertAttendanceToSale() {
  throw new Error("Conversão financeira não habilitada na prévia isolada.");
}
export async function listBrokerAttendanceHistoryReport() {
  return [];
}
export async function listAttendanceReportContacts() {
  return [];
}
export async function listClientAttendanceHistoryReport() {
  return [];
}

// Browser transport for this isolated route. The SQL suite exercises the same operations with RLS.
const testProperties = Array.from({ length: 9 }, (_, i) => ({
  id: `40000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
  title: [
    "Casa Horizonte",
    "Casa Aurora",
    "Casa Jardim",
    "Casa Oliveira",
    "Casa Primavera",
    "Casa Figueira",
    "Casa Safira",
    "Casa Cedro",
    "Casa Azul",
  ][i],
  code: i === 0 ? "1462" : `QA-${i + 1}`,
  codeBrand: "cordial" as const,
  type: "Casa",
  operation: "venda" as const,
  price: 350000 + i * 20000,
  area: 110 + i,
  unit: "m²",
  rooms: 3,
  parking: 1,
  city: "Santa Rosa",
  district: "Centro",
  cover: "/tests/dashboard/audience-fixture-house.jpg",
  reasons: [] as string[],
}));
type TestProperty = (typeof testProperties)[number];
type FixturePropertyLink = {
  linkId: string;
  role: "principal" | "secondary";
  property: TestProperty;
};
const propertyFixtureKey = `qa:crm-properties:${params.get("run") ?? "default"}`;
const propertyLinks = new Map<string, FixturePropertyLink[]>();
if (propertyScenario) {
  const stored = sessionStorage.getItem(propertyFixtureKey);
  if (stored) {
    const parsed = JSON.parse(stored) as {
      rows: Atendimento[];
      links: [string, FixturePropertyLink[]][];
    };
    rows = parsed.rows;
    for (const [id, links] of parsed.links) propertyLinks.set(id, links);
  }
}
function persistPropertyFixture() {
  if (propertyScenario) {
    sessionStorage.setItem(propertyFixtureKey, JSON.stringify({ rows, links: [...propertyLinks] }));
  }
}

function currentTestLinks(row: Atendimento): FixturePropertyLink[] {
  const stored = propertyLinks.get(row.id);
  if (stored) return stored;
  const property = testProperties.find((item) => item.id === row.imovelId);
  if (!property || !row.imovel) return [];
  return [
    {
      linkId: row.id,
      role: "principal",
      property: {
        ...property,
        title: row.imovel.titulo,
        code: row.imovel.codigo ?? property.code,
        codeBrand: "cordial",
      },
    },
  ];
}

function storeTestLinks(row: Atendimento, changes: AtendimentoCreateInput["imoveisVinculados"]) {
  if (!changes) return;
  const existing = currentTestLinks(row);
  if (
    existing.length !== changes.expected.length ||
    existing.some((link, index) => link.linkId !== changes.expected[index])
  )
    throw new Error("O atendimento mudou.");
  const links = changes.order.map((choice, index): FixturePropertyLink => {
    const role = index === 0 ? "principal" : "secondary";
    if ("linkId" in choice) {
      const keep = existing.find((link) => link.linkId === choice.linkId);
      if (!keep) throw new Error("Vínculo inválido.");
      return { ...keep, role };
    }
    const property = testProperties.find((p) => p.id === choice.propertyId);
    if (!property) throw new Error("Imóvel indisponível.");
    return { linkId: crypto.randomUUID(), property, role };
  });
  if (links.length > 5) throw new Error("Vincule até cinco imóveis.");
  propertyLinks.set(row.id, links);
  const main = links[0]?.property;
  row.imovelId = main?.id;
  row.imovelCodigo = main?.code;
  row.imovelDescricao = main?.title;
  row.imovel = main ? { id: main.id, titulo: main.title, codigo: main.code } : undefined;
}

export async function getAttendancePropertyLinks({ data }: { data: string }) {
  checkAccess();
  if (simulatedDb) return queryFixture("properties", data);
  const row = rows.find(({ id }) => id === data);
  return row ? structuredClone(currentTestLinks(row)) : [];
}

export async function searchAttendanceProperties({
  data,
}: {
  data: { term: string; agency: string; purpose: string; offset: number };
}) {
  checkAccess();
  if (data.agency === "morar" || data.purpose === "aluguel") return { items: [], hasMore: false };
  const term = data.term.toLowerCase();
  const items = testProperties.filter((p) => `${p.title} ${p.code}`.toLowerCase().includes(term));
  if (term === "3458") {
    return {
      items: [{ ...testProperties[0], matchedBrand: "morar", matchedCode: "3458" }],
      hasMore: false,
    };
  }
  return { items, hasMore: false };
}

export async function getSimilarAttendanceProperties({
  data,
}: {
  data: { id: string; exclude: string[] };
}) {
  checkAccess();
  await new Promise((resolve) => setTimeout(resolve, data.id === testProperties[0].id ? 350 : 35));
  return testProperties
    .filter((p) => p.id !== data.id && !data.exclude.includes(p.id))
    .slice(0, 5)
    .map((p) => ({ ...p, reasons: ["Mesmo bairro", "Mesma faixa de valor"] }));
}

export async function checkAttendanceProperties({
  data,
}: {
  data: {
    attendanceId: string | null;
    order: AttendancePropertyChoice[];
    agency: string;
    purpose: string;
  };
}) {
  checkAccess();
  if (data.agency === "morar" || data.purpose === "aluguel") return [];
  return data.order.flatMap((choice) => {
    if ("linkId" in choice) {
      const row = rows.find(({ id }) => id === data.attendanceId);
      return row ? currentTestLinks(row).filter((link) => choice.linkId === link.linkId) : [];
    }
    const property = testProperties.find((item) => item.id === choice.propertyId);
    return property ? [{ linkId: null, property }] : [];
  });
}
