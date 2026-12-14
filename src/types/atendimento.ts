export type AtendimentoStatus =
  | "novo"
  | "em_atendimento"
  | "aguardando_retorno"
  | "visita_agendada"
  | "proposta_enviada"
  | "negociacao"
  | "fechado"
  | "perdido"
  | "sem_retorno"
  | "arquivado";

export type PipelineStage =
  | "primeiro_contato"
  | "apresentando_solucao"
  | "visita"
  | "proposta"
  | "fechamento"
  | "perdido"
  | "em_espera"
  | "arquivado";

export const ACTIVE_PIPELINE_STAGES: PipelineStage[] = [
  "primeiro_contato",
  "apresentando_solucao",
  "visita",
  "proposta",
  "fechamento",
];

/** Etapa reservada para atendimentos pausados fora do funil ativo. */
export const WAITING_PIPELINE_STAGE: PipelineStage = "em_espera";

/** Etapas navegáveis do funil: as 5 ativas + a coluna de perdidos. */
export const FUNNEL_PIPELINE_STAGES: PipelineStage[] = [...ACTIVE_PIPELINE_STAGES, "perdido"];

export const pipelineStageOptions = [
  { value: "primeiro_contato", label: "Primeiro contato", short: "1º contato" },
  { value: "apresentando_solucao", label: "Apresentando solução", short: "Solução" },
  { value: "visita", label: "Visita", short: "Visita" },
  { value: "proposta", label: "Proposta", short: "Proposta" },
  { value: "fechamento", label: "Fechamento", short: "Fechamento" },
  { value: "perdido", label: "Perdido", short: "Perdido" },
  { value: "em_espera", label: "Fila de espera", short: "Em espera" },
  { value: "arquivado", label: "Arquivado", short: "Arquivado" },
] as const;

export function pipelineStageLabel(value: PipelineStage): string {
  return pipelineStageOptions.find((o) => o.value === value)?.label ?? value;
}

export function statusToPipelineStage(status: AtendimentoStatus): PipelineStage {
  switch (status) {
    case "novo":
    case "aguardando_retorno":
    case "sem_retorno":
      return "primeiro_contato";
    case "em_atendimento":
      return "apresentando_solucao";
    case "visita_agendada":
      return "visita";
    case "proposta_enviada":
    case "negociacao":
      return "proposta";
    case "fechado":
      return "fechamento";
    case "perdido":
      return "perdido";
    case "arquivado":
      return "arquivado";
    default:
      return "primeiro_contato";
  }
}

export type AtendimentoFinalidade = "compra" | "aluguel" | "ambos";

export type TipoImovelInteresse =
  | "casa"
  | "apartamento"
  | "kitnet"
  | "terreno"
  | "sala_comercial"
  | "area_rural"
  | "sitio_chacara"
  | "outro";

export type OrigemLeadAtendimento =
  | "whatsapp"
  | "ligacao"
  | "email"
  | "instagram"
  | "indicacao"
  | "site"
  | "portal"
  | "presencial"
  | "porta_fria"
  | "patrocinio"
  | "outro";

export type PrioridadeAtendimento = "baixa" | "media" | "alta" | "urgente";

/** Fonte de prospecção normalizada: quem originou o cliente. */
export type FonteProspeccao = "lead_imobiliaria" | "cliente_particular_corretor";

export type ImobiliariaAtendimento = "cordial" | "morar" | "ambas";

export type ProximoPassoAtendimento =
  | "ligar_cliente"
  | "enviar_whatsapp"
  | "enviar_opcoes"
  | "agendar_visita"
  | "fazer_proposta"
  | "aguardar_cliente"
  | "encaminhar_corretor"
  | "outro";

export type ContatoPreferencialAtendimento = "whatsapp" | "ligacao" | "email";
export type DormitoriosAtendimento = "1" | "2" | "3" | "4+" | "nao_aplica";

export type AtendimentoHistorico = {
  id: string;
  data: string;
  descricao: string;
  responsavelId?: string;
  tipo?: "criacao" | "retorno" | "visita" | "proposta" | "status" | "observacao";
};

export type AtendimentoLinkedProperty = {
  id: string;
  titulo: string;
  codigo?: string;
  endereco?: string;
  bairro?: string;
  cidade?: string;
  tipo?: string;
  valor?: number;
};

export type AtendimentoStageTransition = {
  from: PipelineStage | null;
  to: PipelineStage;
  at: string;
  actorId?: string;
  actorName?: string;
  source: string;
};

export type AtendimentoUltimaAcao = {
  tipo: string;
  descricao: string;
  ator?: string;
  em: string;
};

const attendanceEventLabels: Record<string, string> = {
  customer_recontact: "Novo contato",
  negotiation_origin: "Negociação de origem",
  criacao: "Atendimento criado",
  created: "Atendimento criado",
  create: "Atendimento criado",
  insert: "Atendimento criado",
  stage_change: "Etapa alterada",
  status_change: "Status alterado",
  attendance_update: "Atendimento atualizado",
  note: "Nova anotação",
  note_added: "Nova anotação",
  assignment: "Corretor vinculado",
  assigned: "Corretor vinculado",
  broker_change: "Corretor alterado",
  client_link: "Cliente vinculado",
  property_link: "Imóvel vinculado",
  next_return: "Próximo retorno",
  next_action: "Próxima ação",
  first_open: "Aberto pelo corretor",
  opened: "Atendimento aberto",
  updated: "Atendimento atualizado",
  update: "Atendimento atualizado",
  converted: "Convertido em cliente",
  conversion: "Convertido em cliente",
  return_scheduled: "Retorno agendado",
  lost: "Atendimento perdido",
};

export function attendanceEventLabel(eventType: string): string {
  return (
    attendanceEventLabels[eventType] ??
    eventType.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())
  );
}

export type AtendimentoVisita = {
  id: string;
  imobiliaria: ImobiliariaAtendimento;
  inicio: string;
  local: string | null;
};

export interface Atendimento {
  id: string;
  clienteId?: string;
  clienteNome: string;
  telefone: string;
  email?: string;
  contatoPreferencial: ContatoPreferencialAtendimento;
  origem: OrigemLeadAtendimento;
  /** Fonte de prospecção: lead da imobiliária ou cliente particular do corretor. */
  fonteProspeccao?: FonteProspeccao;

  imobiliaria: ImobiliariaAtendimento;
  corretorId?: string;
  corretorNome?: string;
  finalidade: AtendimentoFinalidade;
  tipoImovel: TipoImovelInteresse;
  dormitorios?: DormitoriosAtendimento;
  bairroInteresse?: string;
  orcamentoMin?: number;
  orcamentoMax?: number;
  imovelId?: string;
  imovelCodigo?: string;
  imovelDescricao?: string;
  imovel?: AtendimentoLinkedProperty;
  interesseDescricao?: string;
  prioridade: PrioridadeAtendimento;
  status: AtendimentoStatus;
  pipelineStage: PipelineStage;
  visita?: AtendimentoVisita | null;
  ultimoContato?: string;
  totalNovosContatos?: number;
  lastStageTransition?: AtendimentoStageTransition;
  ultimaAcao?: AtendimentoUltimaAcao;
  proximoRetorno?: string;
  proximoPasso?: ProximoPassoAtendimento;
  observacoes?: string;
  historicoInicial?: string;
  motivoPerda?: string;
  convertidoEmCliente?: boolean;
  clienteConvertidoId?: string;
  openedAt?: string | null;
  /** Usuário que criou o atendimento (usado para permissão de exclusão). */
  criadoPorId?: string;
  historico: AtendimentoHistorico[];
  criadoEm: string;
  /** Instante da atribuição vigente ao corretor, mesmo após a primeira abertura. */
  encaminhadoEm?: string;
  atualizadoEm: string;
}

export type AttendancePropertyChoice = { linkId: string } | { propertyId: string };

export type AttendancePropertyChanges = {
  expected: string[];
  order: AttendancePropertyChoice[];
  secondaryOnly?: boolean;
  version: string | null;
};

export type AtendimentoCreateInput = Omit<
  Atendimento,
  | "id"
  | "historico"
  | "criadoEm"
  | "encaminhadoEm"
  | "atualizadoEm"
  | "convertidoEmCliente"
  | "clienteConvertidoId"
  | "ultimoContato"
  | "totalNovosContatos"
  | "lastStageTransition"
  | "visita"
  | "criadoPorId"
> & { imoveisVinculados?: AttendancePropertyChanges };

export type AtendimentoUpdatePatch = Partial<
  Omit<
    AtendimentoCreateInput,
    | "clienteId"
    | "email"
    | "corretorId"
    | "corretorNome"
    | "dormitorios"
    | "bairroInteresse"
    | "orcamentoMin"
    | "orcamentoMax"
    | "imovelId"
    | "imovelCodigo"
    | "imovelDescricao"
    | "imovel"
    | "interesseDescricao"
    | "proximoRetorno"
    | "proximoPasso"
    | "observacoes"
    | "historicoInicial"
    | "motivoPerda"
  >
> & {
  clienteId?: string | null;
  email?: string | null;
  corretorId?: string | null;
  corretorNome?: string | null;
  dormitorios?: DormitoriosAtendimento | null;
  bairroInteresse?: string | null;
  orcamentoMin?: number | null;
  orcamentoMax?: number | null;
  imovelId?: string | null;
  imovelCodigo?: string | null;
  imovelDescricao?: string | null;
  imovel?: AtendimentoLinkedProperty | null;
  interesseDescricao?: string | null;
  proximoRetorno?: string | null;
  proximoPasso?: ProximoPassoAtendimento | null;
  observacoes?: string | null;
  historicoInicial?: string | null;
  motivoPerda?: string | null;
  convertidoEmCliente?: boolean;
  clienteConvertidoId?: string | null;
};

export const atendimentoStatusOptions = [
  { value: "novo", label: "Novo" },
  { value: "em_atendimento", label: "Em atendimento" },
  { value: "aguardando_retorno", label: "Aguardando retorno" },
  { value: "visita_agendada", label: "Visita agendada" },
  { value: "proposta_enviada", label: "Proposta enviada" },
  { value: "negociacao", label: "Negociação" },
  { value: "fechado", label: "Fechado" },
  { value: "perdido", label: "Perdido" },
  { value: "sem_retorno", label: "Sem retorno" },
  { value: "arquivado", label: "Arquivado" },
] as const;

export const atendimentoFinalidadeOptions = [
  { value: "compra", label: "Compra" },
  { value: "aluguel", label: "Aluguel" },
  { value: "ambos", label: "Ambos" },
] as const;

export const atendimentoTipoImovelOptions = [
  { value: "casa", label: "Casa" },
  { value: "apartamento", label: "Apartamento" },
  { value: "kitnet", label: "Kitnet" },
  { value: "terreno", label: "Terreno" },
  { value: "sala_comercial", label: "Sala comercial" },
  { value: "area_rural", label: "Área rural" },
  { value: "sitio_chacara", label: "Sítio / chácara" },
  { value: "outro", label: "Outro" },
] as const;

export const atendimentoOrigemOptions = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "ligacao", label: "Ligação" },
  { value: "email", label: "E-mail" },
  { value: "instagram", label: "Instagram" },
  { value: "indicacao", label: "Indicação" },
  { value: "site", label: "Site" },
  { value: "portal", label: "Portal" },
  { value: "presencial", label: "Atendimento presencial" },
  { value: "porta_fria", label: "Porta fria" },
  { value: "patrocinio", label: "Patrocínio" },
  { value: "outro", label: "Outro" },
] as const;

export const atendimentoFonteProspeccaoOptions = [
  {
    value: "lead_imobiliaria",
    label: "Lead da imobiliária",
    description: "Cliente originado por ações, canais ou atendimentos da Cordial ou Morar.",
  },
  {
    value: "cliente_particular_corretor",
    label: "Cliente particular do corretor",
    description: "Cliente trazido diretamente pelo corretor, sem origem em lead da imobiliária.",
  },
] as const;

export const atendimentoPrioridadeOptions = [
  { value: "baixa", label: "Baixa" },
  { value: "media", label: "Média" },
  { value: "alta", label: "Alta" },
  { value: "urgente", label: "Urgente" },
] as const;

export const atendimentoImobiliariaOptions = [
  { value: "cordial", label: "Cordial" },
  { value: "morar", label: "Morar" },
  { value: "ambas", label: "Ambas" },
] as const;

export const atendimentoContatoOptions = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "ligacao", label: "Ligação" },
  { value: "email", label: "E-mail" },
] as const;

export const atendimentoDormitoriosOptions = [
  { value: "1", label: "1" },
  { value: "2", label: "2" },
  { value: "3", label: "3" },
  { value: "4+", label: "4+" },
  { value: "nao_aplica", label: "Não se aplica" },
] as const;

export const atendimentoProximoPassoOptions = [
  { value: "ligar_cliente", label: "Ligar para cliente" },
  { value: "enviar_whatsapp", label: "Enviar WhatsApp" },
  { value: "enviar_opcoes", label: "Enviar opções de imóveis" },
  { value: "agendar_visita", label: "Agendar visita" },
  { value: "fazer_proposta", label: "Fazer proposta" },
  { value: "aguardar_cliente", label: "Aguardar cliente" },
  { value: "encaminhar_corretor", label: "Encaminhar para corretor" },
  { value: "outro", label: "Outro" },
] as const;

function optionLabel<T extends string>(options: readonly { value: T; label: string }[], value: T) {
  return options.find((option) => option.value === value)?.label ?? value;
}

export const atendimentoStatusLabel = (value: AtendimentoStatus) =>
  optionLabel(atendimentoStatusOptions, value);
export const atendimentoFinalidadeLabel = (value: AtendimentoFinalidade) =>
  optionLabel(atendimentoFinalidadeOptions, value);
export const atendimentoTipoImovelLabel = (value: TipoImovelInteresse) =>
  optionLabel(atendimentoTipoImovelOptions, value);
export const atendimentoOrigemLabel = (value: OrigemLeadAtendimento) =>
  optionLabel(atendimentoOrigemOptions, value);
export const atendimentoPrioridadeLabel = (value: PrioridadeAtendimento) =>
  optionLabel(atendimentoPrioridadeOptions, value);
export const atendimentoImobiliariaLabel = (value: ImobiliariaAtendimento) =>
  optionLabel(atendimentoImobiliariaOptions, value);
export const atendimentoProximoPassoLabel = (value?: ProximoPassoAtendimento) =>
  value ? optionLabel(atendimentoProximoPassoOptions, value) : "A definir";
export const atendimentoDormitoriosLabel = (value?: DormitoriosAtendimento) =>
  value ? optionLabel(atendimentoDormitoriosOptions, value) : "Não informado";
export const atendimentoFonteProspeccaoLabel = (value?: FonteProspeccao | null) =>
  value
    ? (atendimentoFonteProspeccaoOptions.find((option) => option.value === value)?.label ?? value)
    : "Não informado";

/** Normaliza qualquer valor vindo do banco/legado para a fonte de prospecção. */
export function normalizeFonteProspeccao(value?: string | null): FonteProspeccao | undefined {
  return value === "lead_imobiliaria" || value === "cliente_particular_corretor"
    ? value
    : undefined;
}
