import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Agenciamento,
  AgenciamentoBonus,
  AgenciamentoBonusCandidate,
  AgenciamentoBonusDetail,
  AgenciamentoChecklist,
  AgenciamentoContatoPreferencial,
  AgenciamentoFinalidade,
  AgenciamentoImobiliaria,
  AgenciamentoInput,
  AgenciamentoOrigem,
  AgenciamentoStatus,
  AgenciamentoTipoImovel,
} from "@/types/agenciamento";

export type AgenciamentoDbRow = {
  id: string;
  created_by: string;
  imobiliaria: string;
  finalidade: string | null;
  tipo_imovel: string;
  endereco: string;
  bairro: string | null;
  cidade: string | null;
  codigo_morar?: string | null;
  codigo_cordial?: string | null;
  descricao_imovel: string | null;

  proprietario_nome: string;
  proprietario_telefone: string;
  proprietario_contato_preferencial: string | null;
  proprietario_observacoes: string | null;
  corretor_id: string;
  corretor_nome: string;
  data_agenciamento: string;
  origem: string;
  status: string;
  fotos_realizadas: boolean;
  fotos_horizontal?: boolean | null;
  fotos_vertical?: boolean | null;
  cadastrado_morar?: boolean | null;
  cadastrado_cordial?: boolean | null;
  fotos_drive: boolean;
  placa_instalada: boolean;
  placa_foto_path?: string | null;
  placa_foto_uploaded_at?: string | null;
  cadastrado_site: boolean;
  video_realizado: boolean;
  validado: boolean;
  drive_folder_url: string | null;
  site_url: string | null;
  observacoes_internas: string | null;
  criado_por_nome: string | null;
  validado_por_id: string | null;
  validado_por_nome: string | null;
  validado_em: string | null;
  reprovado_motivo?: string | null;
  reprovado_por_id?: string | null;
  reprovado_por_nome?: string | null;
  reprovado_em?: string | null;
  created_at: string;
  updated_at: string;
};

type UserRole = "admin" | "secretaria" | "corretor" | "financeiro";

type UserProfileRow = {
  nome: string | null;
  iniciais: string | null;
};

const MANAGEMENT_ROLES = new Set<UserRole>(["admin", "secretaria"]);

const orNull = (value?: string | null) =>
  value !== undefined && value !== null && String(value).trim() ? String(value).trim() : null;

const orUndef = (value: string | null) => (value ?? undefined) as string | undefined;

export function rowToAgenciamento(row: AgenciamentoDbRow): Agenciamento {
  return {
    id: row.id,
    tipoImovel: row.tipo_imovel as AgenciamentoTipoImovel,
    endereco: row.endereco,
    bairro: orUndef(row.bairro),
    cidade: orUndef(row.cidade),
    codigoMorar: orUndef(row.codigo_morar ?? null),
    codigoCordial: orUndef(row.codigo_cordial ?? null),
    imobiliaria: row.imobiliaria as AgenciamentoImobiliaria,

    finalidade:
      row.finalidade === "venda" || row.finalidade === "aluguel"
        ? (row.finalidade as AgenciamentoFinalidade)
        : undefined,
    descricaoImovel: orUndef(row.descricao_imovel),
    proprietarioNome: row.proprietario_nome,
    proprietarioTelefone: row.proprietario_telefone,
    proprietarioContatoPreferencial:
      (orUndef(row.proprietario_contato_preferencial) as
        | AgenciamentoContatoPreferencial
        | undefined) ?? "whatsapp",
    proprietarioObservacoes: orUndef(row.proprietario_observacoes),
    corretorId: row.corretor_id,
    corretorNome: row.corretor_nome,
    dataAgenciamento: row.data_agenciamento,
    origem: row.origem as AgenciamentoOrigem,
    status: row.status as AgenciamentoStatus,
    checklist: {
      fotosHorizontal: Boolean(row.fotos_horizontal ?? row.fotos_realizadas),
      fotosVertical: Boolean(row.fotos_vertical ?? row.fotos_realizadas),
      fotosDrive: row.fotos_drive,
      placaInstalada: row.placa_instalada,
      cadastradoMorar: Boolean(row.cadastrado_morar ?? row.cadastrado_site),
      cadastradoCordial: Boolean(row.cadastrado_cordial ?? row.cadastrado_site),
      videoRealizado: row.video_realizado,
      validado: row.validado,
    },
    placaFotoPath: orUndef(row.placa_foto_path ?? null),
    placaFotoUploadedAt: orUndef(row.placa_foto_uploaded_at ?? null),
    driveFolderUrl: orUndef(row.drive_folder_url),
    siteUrl: orUndef(row.site_url),
    observacoesInternas: orUndef(row.observacoes_internas),
    criadoPorId: row.created_by,
    criadoPorNome: orUndef(row.criado_por_nome),
    validadoPorId: orUndef(row.validado_por_id),
    validadoPorNome: orUndef(row.validado_por_nome),
    validadoEm: orUndef(row.validado_em),
    reprovadoMotivo: orUndef(row.reprovado_motivo ?? null),
    reprovadoPorId: orUndef(row.reprovado_por_id ?? null),
    reprovadoPorNome: orUndef(row.reprovado_por_nome ?? null),
    reprovadoEm: orUndef(row.reprovado_em ?? null),
    criadoEm: row.created_at,
    atualizadoEm: row.updated_at,
  };
}

export function validateAgenciamentoInput(input: AgenciamentoInput) {
  if (!input.tipoImovel) throw new Error("Informe o tipo do imóvel.");
  if (!input.imobiliaria) throw new Error("Selecione a imobiliária.");
  if (input.finalidade !== "venda" && input.finalidade !== "aluguel") {
    throw new Error("Classifique o agenciamento como Venda ou Aluguel.");
  }
  if (!input.endereco?.trim()) throw new Error("Informe o endereço.");
  if (!input.proprietarioNome?.trim()) throw new Error("Informe o proprietário.");
  if (!input.proprietarioTelefone?.trim() || input.proprietarioTelefone.replace(/\D/g, "").length < 10) {
    throw new Error("Informe um telefone válido.");
  }
  if (!input.corretorId?.trim()) throw new Error("Informe o corretor responsável.");
  if (!input.corretorNome?.trim()) throw new Error("Informe o nome do corretor.");
  if (!input.dataAgenciamento?.trim()) throw new Error("Informe a data do agenciamento.");
  if (!input.origem) throw new Error("Informe a origem.");
  if (!input.status) throw new Error("Informe o status.");
}

export async function getUserRoles(supabase: SupabaseClient, userId: string): Promise<UserRole[]> {
  const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => row.role as UserRole);
}

export function canManageAgenciamentos(roles: UserRole[]) {
  return roles.some((role) => MANAGEMENT_ROLES.has(role));
}

export async function getUserDisplayName(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select("nome,iniciais")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const profile = data as UserProfileRow | null;
  return profile?.nome?.trim() || profile?.iniciais?.trim() || "Corretor";
}

export function inputToPayload(
  input: AgenciamentoInput,
  userId: string,
  userName: string,
  canManage: boolean,
) {
  const checklist: AgenciamentoChecklist = input.checklist;
  const brokerId = canManage ? input.corretorId : userId;
  const brokerName = canManage ? input.corretorNome : userName;
  return {
    created_by: userId,
    imobiliaria: input.imobiliaria,
    finalidade: input.finalidade,
    tipo_imovel: input.tipoImovel,
    endereco: input.endereco.trim(),
    bairro: orNull(input.bairro),
    cidade: orNull(input.cidade),
    codigo_morar: orNull(input.codigoMorar),
    codigo_cordial: orNull(input.codigoCordial),
    descricao_imovel: orNull(input.descricaoImovel),

    proprietario_nome: input.proprietarioNome.trim(),
    proprietario_telefone: input.proprietarioTelefone.trim(),
    proprietario_contato_preferencial: orNull(input.proprietarioContatoPreferencial),
    proprietario_observacoes: orNull(input.proprietarioObservacoes),
    corretor_id: brokerId,
    corretor_nome: brokerName,
    data_agenciamento: input.dataAgenciamento.slice(0, 10),
    origem: input.origem,
    status: canManage && checklist.validado ? "validado" : input.status,
    fotos_realizadas: Boolean(checklist.fotosHorizontal) && Boolean(checklist.fotosVertical),
    fotos_horizontal: Boolean(checklist.fotosHorizontal),
    fotos_vertical: Boolean(checklist.fotosVertical),
    fotos_drive: Boolean(checklist.fotosDrive),
    placa_instalada: Boolean(checklist.placaInstalada),
    cadastrado_site: Boolean(checklist.cadastradoMorar) && Boolean(checklist.cadastradoCordial),
    cadastrado_morar: Boolean(checklist.cadastradoMorar),
    cadastrado_cordial: Boolean(checklist.cadastradoCordial),
    video_realizado: Boolean(checklist.videoRealizado),
    validado: canManage ? Boolean(checklist.validado) : false,
    drive_folder_url: orNull(input.driveFolderUrl),
    site_url: orNull(input.siteUrl),
    observacoes_internas: orNull(input.observacoesInternas),
    criado_por_nome: userName,
  };
}

export function patchToPayload(patchInput: Partial<AgenciamentoInput>, canManage: boolean) {
  const patch: Record<string, unknown> = {};
  if (patchInput.imobiliaria !== undefined) patch.imobiliaria = patchInput.imobiliaria;
  if (patchInput.finalidade !== undefined) {
    patch.finalidade =
      patchInput.finalidade === "venda" || patchInput.finalidade === "aluguel"
        ? patchInput.finalidade
        : null;
  }
  if (patchInput.tipoImovel !== undefined) patch.tipo_imovel = patchInput.tipoImovel;
  if (patchInput.endereco !== undefined) patch.endereco = patchInput.endereco.trim();
  if (patchInput.bairro !== undefined) patch.bairro = orNull(patchInput.bairro);
  if (patchInput.cidade !== undefined) patch.cidade = orNull(patchInput.cidade);
  if (patchInput.codigoMorar !== undefined) patch.codigo_morar = orNull(patchInput.codigoMorar);
  if (patchInput.codigoCordial !== undefined) patch.codigo_cordial = orNull(patchInput.codigoCordial);

  if (patchInput.descricaoImovel !== undefined) {
    patch.descricao_imovel = orNull(patchInput.descricaoImovel);
  }
  if (patchInput.proprietarioNome !== undefined) {
    patch.proprietario_nome = patchInput.proprietarioNome.trim();
  }
  if (patchInput.proprietarioTelefone !== undefined) {
    patch.proprietario_telefone = patchInput.proprietarioTelefone.trim();
  }
  if (patchInput.proprietarioContatoPreferencial !== undefined) {
    patch.proprietario_contato_preferencial = orNull(patchInput.proprietarioContatoPreferencial);
  }
  if (patchInput.proprietarioObservacoes !== undefined) {
    patch.proprietario_observacoes = orNull(patchInput.proprietarioObservacoes);
  }
  if (canManage && patchInput.corretorId !== undefined) patch.corretor_id = patchInput.corretorId;
  if (canManage && patchInput.corretorNome !== undefined) patch.corretor_nome = patchInput.corretorNome;
  if (patchInput.dataAgenciamento !== undefined) {
    patch.data_agenciamento = patchInput.dataAgenciamento.slice(0, 10);
  }
  if (patchInput.origem !== undefined) patch.origem = patchInput.origem;
  if (patchInput.status !== undefined) {
    patch.status = !canManage && patchInput.status === "validado" ? "em_andamento" : patchInput.status;
  }
  if (patchInput.driveFolderUrl !== undefined) patch.drive_folder_url = orNull(patchInput.driveFolderUrl);
  if (patchInput.siteUrl !== undefined) patch.site_url = orNull(patchInput.siteUrl);
  if (patchInput.observacoesInternas !== undefined) {
    patch.observacoes_internas = orNull(patchInput.observacoesInternas);
  }
  if (patchInput.checklist) {
    const checklist = patchInput.checklist;
    if (checklist.fotosHorizontal !== undefined) {
      patch.fotos_horizontal = Boolean(checklist.fotosHorizontal);
    }
    if (checklist.fotosVertical !== undefined) {
      patch.fotos_vertical = Boolean(checklist.fotosVertical);
    }
    if (checklist.fotosHorizontal !== undefined || checklist.fotosVertical !== undefined) {
      patch.fotos_realizadas = Boolean(checklist.fotosHorizontal) && Boolean(checklist.fotosVertical);
    }
    if (checklist.fotosDrive !== undefined) patch.fotos_drive = Boolean(checklist.fotosDrive);
    if (checklist.placaInstalada !== undefined) {
      patch.placa_instalada = Boolean(checklist.placaInstalada);
      // Desmarcar a placa descarta a prova; ligar só vale com foto (trigger do banco).
      if (!checklist.placaInstalada) {
        patch.placa_foto_path = null;
        patch.placa_foto_mime = null;
        patch.placa_foto_uploaded_at = null;
      }
    }
    if (checklist.cadastradoMorar !== undefined) {
      patch.cadastrado_morar = Boolean(checklist.cadastradoMorar);
    }
    if (checklist.cadastradoCordial !== undefined) {
      patch.cadastrado_cordial = Boolean(checklist.cadastradoCordial);
    }
    if (checklist.cadastradoMorar !== undefined || checklist.cadastradoCordial !== undefined) {
      patch.cadastrado_site = Boolean(checklist.cadastradoMorar) && Boolean(checklist.cadastradoCordial);
    }
    if (checklist.videoRealizado !== undefined) patch.video_realizado = Boolean(checklist.videoRealizado);
    if (canManage && checklist.validado !== undefined) patch.validado = Boolean(checklist.validado);
  }
  return patch;
}
export type AgenciamentoBonusDbRow = {
  id: string;
  corretor_id: string;
  corretor_nome: string | null;
  categoria: string;
  periodo_ref: string | null;
  nivel: number;
  listings_count: number;
  placas_count: number;
  status: string;
  achieved_at: string;
  cancelamento_origem?: string | null;
};

export function rowToBonus(row: AgenciamentoBonusDbRow): AgenciamentoBonus {
  return {
    id: row.id,
    corretorId: row.corretor_id,
    corretorNome: row.corretor_nome ?? undefined,
    categoria: row.categoria as AgenciamentoBonus["categoria"],
    periodoRef: row.periodo_ref ?? undefined,
    nivel: row.nivel,
    listingsCount: row.listings_count,
    placasCount: row.placas_count,
    status: row.status as AgenciamentoBonus["status"],
    conquistadoEm: row.achieved_at,
    cancelamentoOrigem:
      row.cancelamento_origem === "automatico" || row.cancelamento_origem === "manual"
        ? row.cancelamento_origem
        : undefined,
  };
}

type BonusItemJson = {
  item_id: string;
  agenciamento_id: string | null;
  codigo_cordial: string | null;
  codigo_morar: string | null;
  imobiliaria: string | null;
  endereco_curto: string | null;
  data_agenciamento: string | null;
  placa_instalada: boolean;
  conta: boolean;
  motivos: string[] | null;
  validado: boolean;
  origem: string;
};

type BonusSwapJson = {
  id: string;
  removido: string | null;
  incluido: string | null;
  origem: string;
  motivo: string;
  feito_por: string | null;
  feito_em: string;
};

export type AgenciamentoBonusDetailJson = {
  bonus_id: string;
  meta: number;
  validos: number;
  placas_validas: number;
  incompleta: boolean;
  itens: BonusItemJson[] | null;
  trocas: BonusSwapJson[] | null;
};

const text = (value: string | null | undefined) => {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : undefined;
};

/** Converte o retorno de public.agenciamento_bonus_details para o formato da tela. */
export function jsonToBonusDetail(json: AgenciamentoBonusDetailJson): AgenciamentoBonusDetail {
  return {
    meta: json.meta,
    validos: json.validos,
    placasValidas: json.placas_validas,
    incompleta: json.incompleta,
    itens: (json.itens ?? []).map((item) => ({
      itemId: item.item_id,
      agenciamentoId: item.agenciamento_id ?? undefined,
      codigoCordial: text(item.codigo_cordial),
      codigoMorar: text(item.codigo_morar),
      imobiliaria: (item.imobiliaria as AgenciamentoImobiliaria | null) ?? undefined,
      enderecoCurto: text(item.endereco_curto),
      dataAgenciamento: item.data_agenciamento ?? undefined,
      placaInstalada: Boolean(item.placa_instalada),
      conta: Boolean(item.conta),
      motivos: item.motivos ?? [],
      validado: Boolean(item.validado),
      origem:
        item.origem === "troca_manual" || item.origem === "backfill" ? item.origem : "automatico",
    })),
    trocas: (json.trocas ?? []).map((swap) => ({
      id: swap.id,
      removido: text(swap.removido),
      incluido: text(swap.incluido),
      origem: swap.origem === "troca_manual" ? "troca_manual" : "automatico",
      motivo: swap.motivo,
      feitoPor: text(swap.feito_por),
      feitoEm: swap.feito_em,
    })),
  };
}

export type AgenciamentoBonusCandidateJson = {
  agenciamento_id: string;
  codigo_cordial: string | null;
  codigo_morar: string | null;
  imobiliaria: string | null;
  endereco_curto: string | null;
  bairro: string | null;
  data_agenciamento: string;
  placa_instalada: boolean;
  validado: boolean;
  mesmo_ciclo: boolean;
};

export function jsonToBonusCandidate(json: AgenciamentoBonusCandidateJson): AgenciamentoBonusCandidate {
  return {
    agenciamentoId: json.agenciamento_id,
    codigoCordial: text(json.codigo_cordial),
    codigoMorar: text(json.codigo_morar),
    imobiliaria: (json.imobiliaria as AgenciamentoImobiliaria | null) ?? undefined,
    enderecoCurto: text(json.endereco_curto),
    bairro: text(json.bairro),
    dataAgenciamento: json.data_agenciamento,
    placaInstalada: Boolean(json.placa_instalada),
    validado: Boolean(json.validado),
    mesmoCiclo: Boolean(json.mesmo_ciclo),
  };
}
