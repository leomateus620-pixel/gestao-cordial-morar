import { guaranteePerson } from "./workspace-guarantee";
import { z } from "zod";
import { CONTRACT_TEMPLATES } from "./contract-templates";
import {
  contractWorkflowReview,
  rentalWorkspaceSchema,
  templateOptionsSchema,
  workspaceBaseIssues,
  workspaceInputFromContract,
  type RentalWorkspaceDraft,
  type RentalWorkspaceInput,
} from "./contract-workflow";
import { createServerFn } from "@tanstack/react-start";
import { sanitizeSpouse } from "./guarantor-spouse";
import { normalizeCalendarDate, requireCalendarDate } from "./calendar-date";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  DELETE_CONFIRM_SIGNED,
  DELETE_NOT_FOUND,
  deletionBlockReasons,
  needsReinforcedConfirmation,
  parseDeletionImpact,
  translateDeletionError,
} from "./contract-deletion";
import { findDuplicateRentals } from "./duplicate-check";
import {
  assertPaymentReferenceRecorded,
  nextPaymentDueDate,
} from "@/lib/rentals/payment-reference";
import { canReviewContractDocument } from "@/lib/rentals/entry-inspection";
import {
  assertRentalWorkflowAccess,
  loadContractEntryInspectionState,
  readRentalDataRevision,
} from "@/lib/rentals/entry-inspection.server";
import {
  RENTAL_PROPERTY_COLUMNS,
  mapRentalPropertyRow,
  type RentalPropertyRow,
} from "@/lib/rentals/rental-property.mapper";
import type {
  RentalBrand,
  RentalContract,
  RentalContractFull,
  RentalContractGuaranteeInput,
  RentalContractGuaranteeItem,
  RentalContractInput,
  RentalContractStatus,
  RentalContractTenantInput,
  RentalGuarantor,
  RentalGuarantorInput,
  RentalKpis,
  RentalPaymentStatus,
  RentalProperty,
  RentalPropertyInput,
  RentalPropertyStatus,
  RentalPropertyType,
  RentalTenant,
  RentalTenantInput,
} from "@/types/rental";

const orNull = (v?: string | null) =>
  v !== undefined && v !== null && String(v).trim() ? String(v).trim() : null;
const numOrNull = (v?: number | null) =>
  v === undefined || v === null || Number.isNaN(Number(v)) ? null : Number(v);

// ----- Row → DTO mappers -----
type TenantRow = {
  id: string;
  nome: string;
  cpf_cnpj: string | null;
  telefone: string;
  email: string | null;
  data_nascimento: string | null;
  endereco: string | null;
  profissao: string | null;
  renda_aproximada: number | null;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
};
type GuarantorRow = {
  id: string;
  nome: string;
  cpf_cnpj: string | null;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
  profissao: string | null;
  vinculo: string | null;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
};
type ContractRow = {
  id: string;
  created_by: string | null;
  property_id: string;
  tenant_id: string;
  guarantor_id: string | null;
  valor_mensal: number;
  comissao_mensal: number | null;
  valor_caucao: number | null;
  garantia_tipo: string | null;
  seguro_seguradora: string | null;
  seguro_apolice: string | null;
  seguro_valor_mensal: number | null;
  data_inicio: string;
  data_fim: string;
  dia_vencimento: number;
  status: string;
  payment_status: string;
  proximo_vencimento: string | null;
  data_encerramento: string | null;
  observacoes: string | null;
  brand: string;
  template_options?: unknown;
  created_at: string;
  updated_at: string;
};

function mapTenant(r: TenantRow): RentalTenant {
  return {
    id: r.id,
    nome: r.nome,
    cpfCnpj: r.cpf_cnpj,
    telefone: r.telefone,
    email: r.email,
    dataNascimento: r.data_nascimento,
    endereco: r.endereco,
    profissao: r.profissao,
    rendaAproximada: r.renda_aproximada,
    observacoes: r.observacoes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
function mapGuarantor(r: GuarantorRow): RentalGuarantor {
  return {
    id: r.id,
    nome: r.nome,
    cpfCnpj: r.cpf_cnpj,
    telefone: r.telefone,
    email: r.email,
    endereco: r.endereco,
    profissao: r.profissao,
    vinculo: r.vinculo,
    observacoes: r.observacoes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
function mapContract(r: ContractRow): RentalContract {
  return {
    id: r.id,
    ...(r.created_by ? { createdById: r.created_by } : {}),
    propertyId: r.property_id,
    tenantId: r.tenant_id,
    guarantorId: r.guarantor_id,
    valorMensal: Number(r.valor_mensal),
    comissaoMensal:
      r.comissao_mensal !== null && r.comissao_mensal !== undefined
        ? Number(r.comissao_mensal)
        : null,
    valorCaucao: r.valor_caucao !== null ? Number(r.valor_caucao) : null,
    garantiaTipo: (r.garantia_tipo as RentalContract["garantiaTipo"]) ?? "sem_garantia",
    seguroSeguradora: r.seguro_seguradora,
    seguroApolice: r.seguro_apolice,
    seguroValorMensal: r.seguro_valor_mensal !== null ? Number(r.seguro_valor_mensal) : null,
    dataInicio: r.data_inicio,
    dataFim: r.data_fim,
    diaVencimento: r.dia_vencimento,
    status: r.status as RentalContractStatus,
    paymentStatus: r.payment_status as RentalPaymentStatus,
    proximoVencimento: r.proximo_vencimento,
    dataEncerramento: r.data_encerramento,
    observacoes: r.observacoes,
    brand: r.brand as RentalBrand,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function propertyPayload(input: RentalPropertyInput) {
  return {
    apelido: input.apelido.trim(),
    tipo: input.tipo,
    logradouro: input.logradouro.trim(),
    numero: orNull(input.numero),
    complemento: orNull(input.complemento),
    bairro: orNull(input.bairro),
    cidade: orNull(input.cidade),
    uf: orNull(input.uf),
    cep: orNull(input.cep),
    quartos: numOrNull(input.quartos),
    banheiros: numOrNull(input.banheiros),
    vagas: numOrNull(input.vagas),
    area_m2: numOrNull(input.areaM2),
    valor_sugerido: numOrNull(input.valorSugerido),
    status: input.status,
    observacoes: orNull(input.observacoes),
    brand: input.brand,
    proprietario_nome: orNull(input.proprietarioNome),
    proprietario_cpf: orNull(input.proprietarioCpf),
    proprietario_email: orNull(input.proprietarioEmail),
    proprietario_telefone: orNull(input.proprietarioTelefone),
  };
}
function tenantPayload(input: RentalTenantInput) {
  return {
    nome: input.nome.trim(),
    cpf_cnpj: orNull(input.cpfCnpj),
    telefone: (input.telefone ?? "").trim(),
    email: orNull(input.email),
    data_nascimento: orNull(input.dataNascimento),
    endereco: orNull(input.endereco),
    profissao: orNull(input.profissao),
    renda_aproximada: numOrNull(input.rendaAproximada),
    observacoes: orNull(input.observacoes),
  };
}
function safeSpouse(v: unknown) {
  try {
    return sanitizeSpouse(v);
  } catch {
    return null;
  }
}
function guarantorPayload(input: RentalGuarantorInput) {
  return {
    nome: input.nome.trim(),
    cpf_cnpj: orNull(input.cpfCnpj),
    telefone: orNull(input.telefone),
    email: orNull(input.email),
    endereco: orNull(input.endereco),
    profissao: orNull(input.profissao),
    vinculo: orNull(input.vinculo),
    observacoes: orNull(input.observacoes),
  };
}

function nextDueDate(start: string, dia: number): string {
  const today = new Date();
  const base = new Date(start);
  const ref = base > today ? base : today;
  let year = ref.getFullYear();
  let month = ref.getMonth();
  const candidate = new Date(year, month, Math.min(dia, 28));
  if (candidate < ref) {
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
  }
  const d = new Date(year, month, Math.min(dia, 28));
  return d.toISOString().slice(0, 10);
}

type RctRow = {
  id: string;
  contract_id: string;
  tenant_id: string;
  is_primary: boolean;
  position: number;
};
type RcgRow = {
  id: string;
  contract_id: string;
  guarantor_id: string | null;
  tipo: RentalContractGuaranteeItem["tipo"];
  valor_caucao: number | null;
  seguro_seguradora: string | null;
  seguro_apolice: string | null;
  seguro_valor_mensal: number | null;
  is_primary: boolean;
  position: number;
  conjuge?: unknown;
};

type EnrichmentRows = {
  rental_properties: RentalPropertyRow;
  rental_contract_tenants: RctRow;
  rental_contract_guarantors: RcgRow;
  rental_tenants: TenantRow;
  rental_guarantors: GuarantorRow;
};

type SupabaseListResult<T> = {
  data: T[] | null;
  error: { message: string } | null;
};

type SupabaseCtx = {
  from<Table extends keyof EnrichmentRows>(
    table: Table,
  ): {
    select: (columns: string) => {
      in: (
        column: string,
        values: string[],
      ) => PromiseLike<SupabaseListResult<EnrichmentRows[Table]>>;
    };
  };
};

const emptySupabaseList = <T>(): Promise<SupabaseListResult<T>> =>
  Promise.resolve({ data: [], error: null });

async function enrichContracts(
  supabase: SupabaseCtx,
  rows: ContractRow[],
): Promise<RentalContractFull[]> {
  if (rows.length === 0) return [];
  const contractIds = rows.map((r) => r.id);
  const propIds = Array.from(new Set(rows.map((r) => r.property_id)));

  const [props, rctRes, rcgRes] = await Promise.all([
    supabase.from("rental_properties").select(RENTAL_PROPERTY_COLUMNS).in("id", propIds),
    supabase.from("rental_contract_tenants").select("*").in("contract_id", contractIds),
    supabase.from("rental_contract_guarantors").select("*").in("contract_id", contractIds),
  ]);
  if (props.error) throw new Error(props.error.message);
  if (rctRes.error) throw new Error(rctRes.error.message);
  if (rcgRes.error) throw new Error(rcgRes.error.message);

  const rcts = rctRes.data ?? [];
  const rcgs = rcgRes.data ?? [];

  // Fallback: contracts without join rows still show legacy tenant/guarantor.
  const legacyTenantByContract = new Map<string, string>();
  const legacyGuarantorByContract = new Map<string, string>();
  for (const r of rows) {
    if (!rcts.some((x) => x.contract_id === r.id)) legacyTenantByContract.set(r.id, r.tenant_id);
    if (r.guarantor_id && !rcgs.some((x) => x.contract_id === r.id))
      legacyGuarantorByContract.set(r.id, r.guarantor_id);
  }

  const tenantIds = Array.from(
    new Set([
      ...rcts.map((x) => x.tenant_id),
      ...Array.from(legacyTenantByContract.values()),
      ...rows.map((r) => r.tenant_id),
    ]),
  );
  const guarIds = Array.from(
    new Set(
      [
        ...rcgs.map((x) => x.guarantor_id).filter((v): v is string => Boolean(v)),
        ...Array.from(legacyGuarantorByContract.values()),
      ].filter(Boolean),
    ),
  );

  const [tenants, guarantors] = await Promise.all([
    tenantIds.length
      ? supabase.from("rental_tenants").select("*").in("id", tenantIds)
      : emptySupabaseList<TenantRow>(),
    guarIds.length
      ? supabase.from("rental_guarantors").select("*").in("id", guarIds)
      : emptySupabaseList<GuarantorRow>(),
  ]);
  if (tenants.error) throw new Error(tenants.error.message);
  if (guarantors.error) throw new Error(guarantors.error.message);

  const pMap = new Map(
    (props.data ?? []).map((property) => [property.id, mapRentalPropertyRow(property)]),
  );
  const tMap = new Map((tenants.data ?? []).map((t) => [t.id, mapTenant(t)]));
  const gMap = new Map((guarantors.data ?? []).map((g) => [g.id, mapGuarantor(g)]));

  const rctByContract = new Map<string, RctRow[]>();
  for (const x of rcts) {
    const arr = rctByContract.get(x.contract_id) ?? [];
    arr.push(x);
    rctByContract.set(x.contract_id, arr);
  }
  const rcgByContract = new Map<string, RcgRow[]>();
  for (const x of rcgs) {
    const arr = rcgByContract.get(x.contract_id) ?? [];
    arr.push(x);
    rcgByContract.set(x.contract_id, arr);
  }

  const result: RentalContractFull[] = [];
  for (const r of rows) {
    const property = pMap.get(r.property_id);
    if (!property) continue;

    // Tenants list from join (or legacy fallback).
    let tenantList: RentalTenant[] = [];
    const joinTenants = (rctByContract.get(r.id) ?? [])
      .slice()
      .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.position - b.position);
    if (joinTenants.length > 0) {
      tenantList = joinTenants
        .map((x) => tMap.get(x.tenant_id))
        .filter((v): v is RentalTenant => Boolean(v));
    } else {
      const t = tMap.get(r.tenant_id);
      if (t) tenantList = [t];
    }
    if (tenantList.length === 0) continue;
    const primaryTenant = tenantList[0];

    // Guarantees list from join (or legacy fallback).
    let guaranteeList: RentalContractGuaranteeItem[] = [];
    const joinGuars = (rcgByContract.get(r.id) ?? [])
      .slice()
      .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.position - b.position);
    if (joinGuars.length > 0) {
      guaranteeList = joinGuars.map((x) => ({
        id: x.id,
        tipo: x.tipo,
        guarantor: x.guarantor_id ? (gMap.get(x.guarantor_id) ?? null) : null,
        valorCaucao: x.valor_caucao !== null ? Number(x.valor_caucao) : null,
        seguroSeguradora: x.seguro_seguradora,
        seguroApolice: x.seguro_apolice,
        seguroValorMensal: x.seguro_valor_mensal !== null ? Number(x.seguro_valor_mensal) : null,
        isPrimary: x.is_primary,
        conjuge: x.tipo === "fiador" ? safeSpouse(x.conjuge) : null,
      }));
    } else if (r.garantia_tipo && r.garantia_tipo !== "sem_garantia") {
      guaranteeList = [
        {
          tipo: r.garantia_tipo as RentalContractGuaranteeItem["tipo"],
          guarantor: r.guarantor_id ? (gMap.get(r.guarantor_id) ?? null) : null,
          valorCaucao: r.valor_caucao !== null ? Number(r.valor_caucao) : null,
          seguroSeguradora: r.seguro_seguradora,
          seguroApolice: r.seguro_apolice,
          seguroValorMensal: r.seguro_valor_mensal !== null ? Number(r.seguro_valor_mensal) : null,
          isPrimary: true,
        },
      ];
    }

    result.push({
      ...mapContract(r),
      templateOptions: templateOptionsSchema.safeParse(r.template_options).data ?? {},
      property,
      tenant: primaryTenant,
      guarantor: guaranteeList[0]?.guarantor ?? null,
      tenants: tenantList,
      guarantees: guaranteeList,
    });
  }
  return result;
}

// ============================ LIST ============================
export const listRentalContracts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<RentalContractFull[]> => {
    const { data: contracts, error } = await context.supabase
      .from("rental_contracts")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return enrichContracts(
      context.supabase as unknown as SupabaseCtx,
      (contracts ?? []) as unknown as ContractRow[],
    );
  });

// ============================ KPIs ============================
export const getRentalKpis = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<RentalKpis> => {
    const { data: contracts, error } = await context.supabase
      .from("rental_contracts")
      .select("status,payment_status,valor_mensal,comissao_mensal,data_fim,proximo_vencimento");
    if (error) throw new Error(error.message);
    const { data: props, error: pErr } = await context.supabase
      .from("rental_properties")
      .select("status");
    if (pErr) throw new Error(pErr.message);

    const list = (contracts ?? []) as Array<{
      status: string;
      payment_status: string;
      valor_mensal: number;
      comissao_mensal: number | null;
      data_fim: string;
      proximo_vencimento: string | null;
    }>;
    const today = new Date();
    const in30 = new Date();
    in30.setDate(today.getDate() + 30);

    let receita = 0;
    let comissao = 0;
    let ativos = 0;
    let pendentes = 0;
    let vencendo = 0;
    let atrasos = 0;

    for (const c of list) {
      if (c.status === "ativo") {
        ativos++;
        receita += Number(c.valor_mensal) || 0;
        comissao += Number(c.comissao_mensal) || 0;
        const fim = new Date(c.data_fim);
        if (fim >= today && fim <= in30) vencendo++;
      }
      if (c.status === "pendente_assinatura") pendentes++;
      if (c.payment_status === "atrasado") atrasos++;
    }

    const imoveisDisponiveis = ((props ?? []) as Array<{ status: string }>).filter(
      (p) => p.status === "disponivel",
    ).length;

    return {
      receitaMensalAtiva: receita,
      comissaoMensalAtiva: comissao,
      comissaoPercentualMedio: receita > 0 ? (comissao / receita) * 100 : 0,
      contratosAtivos: ativos,
      contratosPendentes: pendentes,
      vencendoEm30: vencendo,
      atrasos,
      imoveisDisponiveis,
    };
  });

// ============================ LOOKUPS ============================
export const listRentalProperties = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<RentalProperty[]> => {
    const { data, error } = await context.supabase
      .from("rental_properties")
      .select(RENTAL_PROPERTY_COLUMNS)
      .order("apelido", { ascending: true });
    if (error) throw new Error(error.message);
    return ((data ?? []) as unknown as RentalPropertyRow[]).map(mapRentalPropertyRow);
  });

export const listRentalTenants = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<RentalTenant[]> => {
    const { data, error } = await context.supabase
      .from("rental_tenants")
      .select("*")
      .order("nome", { ascending: true });
    if (error) throw new Error(error.message);
    return ((data ?? []) as unknown as TenantRow[]).map(mapTenant);
  });

// ============================ CREATE ============================
function normalizeTenants(input: RentalContractInput): RentalContractTenantInput[] {
  const arr = (input.tenants ?? []).filter(
    (t): t is RentalContractTenantInput => !!t && !!(t.existingId || t.data),
  );
  if (arr.length > 0) return arr;
  if (input.tenant) return [input.tenant];
  return [];
}

function normalizeGuarantees(input: RentalContractInput): RentalContractGuaranteeInput[] {
  const arr = (input.guarantees ?? []).filter((g) => !!g && !!g.tipo);
  if (arr.length > 0) return arr;
  const t = input.garantiaTipo;
  if (!t || t === "sem_garantia") return [];
  return [
    {
      tipo: t,
      guarantor: input.guarantor ?? null,
      valorCaucao: input.valorCaucao ?? null,
      seguroSeguradora: input.seguroSeguradora ?? null,
      seguroApolice: input.seguroApolice ?? null,
      seguroValorMensal: input.seguroValorMensal ?? null,
    },
  ];
}

function validateInput(input: RentalContractInput) {
  if (normalizeCalendarDate(input.dataInicio) !== undefined)
    input.dataInicio = requireCalendarDate(input.dataInicio, "Data de início");
  if (normalizeCalendarDate(input.dataFim) !== undefined)
    input.dataFim = requireCalendarDate(input.dataFim, "Data de fim");
  if (!input.property?.existingId && !input.property?.data?.apelido?.trim())
    throw new Error("Selecione ou cadastre um imóvel.");
  const tenants = normalizeTenants(input);
  if (tenants.length === 0) throw new Error("Adicione pelo menos um locatário.");
  for (const t of tenants) {
    if (!t.existingId) {
      if (!t.data?.nome?.trim()) throw new Error("Nome do locatário é obrigatório.");
      const tel = (t.data?.telefone ?? "").replace(/\D/g, "");
      if (tel.length < 10) throw new Error("Informe um telefone válido para todos os locatários.");
      const email = t.data?.email;
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        throw new Error("E-mail de locatário inválido.");
    }
  }
  const guarantees = normalizeGuarantees(input);
  for (const g of guarantees) {
    if (g.tipo === "fiador") {
      if (!g.guarantor?.existingId && !g.guarantor?.data?.nome?.trim())
        throw new Error("Informe o nome de todos os fiadores.");
      sanitizeSpouse(g.conjuge);
    } else if (g.tipo === "caucao") {
      if (!g.valorCaucao || Number(g.valorCaucao) <= 0)
        throw new Error("Informe o valor da caução.");
    } else if (g.tipo === "seguro_fianca") {
      if (!g.seguroSeguradora?.trim()) throw new Error("Informe a seguradora do seguro fiança.");
    }
  }
  if (!input.valorMensal || input.valorMensal <= 0)
    throw new Error("Informe um valor mensal maior que zero.");
  if (!input.dataInicio) throw new Error("Informe a data de início.");
  if (!input.dataFim) throw new Error("Informe a data de fim.");
  if (new Date(input.dataFim) <= new Date(input.dataInicio))
    throw new Error("A data de fim deve ser posterior à data de início.");
  if (input.diaVencimento < 1 || input.diaVencimento > 31)
    throw new Error("Dia de vencimento inválido.");
}

export const createRentalContract = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: RentalContractInput) => d)
  .handler(async ({ data, context }): Promise<RentalContractFull> => {
    validateInput(data);
    const supabase = context.supabase;
    const tenantsIn = normalizeTenants(data);
    const guaranteesIn = normalizeGuarantees(data);

    // 1. Property
    let propertyId = data.property.existingId ?? null;
    if (!propertyId) {
      const payload = { ...propertyPayload(data.property.data!), created_by: context.userId };
      const { data: inserted, error } = await supabase
        .from("rental_properties")
        .insert(payload as never)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      propertyId = (inserted as unknown as RentalPropertyRow).id;
    }

    // 1b. Block duplicate active contract for the property
    if (data.status === "ativo" || data.status === "pendente_assinatura") {
      const { data: dup, error: dupErr } = await supabase
        .from("rental_contracts")
        .select("id")
        .eq("property_id", propertyId)
        .in("status", ["ativo", "pendente_assinatura"]);
      if (dupErr) throw new Error(dupErr.message);
      if ((dup ?? []).length > 0)
        throw new Error("Este imóvel já possui um contrato ativo ou pendente.");
    }

    // 2. Tenants (resolve, insert, or update-in-place)
    const tenantIds: string[] = [];
    for (const t of tenantsIn) {
      if (t.existingId) {
        if (t.data && t.data.nome?.trim()) {
          const { error: upErr } = await supabase
            .from("rental_tenants")
            .update(tenantPayload(t.data) as never)
            .eq("id", t.existingId);
          if (upErr) throw new Error(upErr.message);
        }
        tenantIds.push(t.existingId);
      } else {
        const payload = { ...tenantPayload(t.data!), created_by: context.userId };
        const { data: inserted, error } = await supabase
          .from("rental_tenants")
          .insert(payload as never)
          .select("*")
          .single();
        if (error) throw new Error(error.message);
        tenantIds.push((inserted as unknown as TenantRow).id);
      }
    }
    const primaryTenantId = tenantIds[0];

    // 3. Guarantees: resolve fiador guarantors first
    type ResolvedGuarantee = RentalContractGuaranteeInput & { guarantorId: string | null };
    const resolved: ResolvedGuarantee[] = [];
    for (const g of guaranteesIn) {
      let guarantorId: string | null = null;
      if (g.tipo === "fiador") {
        if (g.guarantor?.existingId) {
          if (g.guarantor.data && g.guarantor.data.nome?.trim()) {
            const { error: upErr } = await supabase
              .from("rental_guarantors")
              .update(guarantorPayload(g.guarantor.data) as never)
              .eq("id", g.guarantor.existingId);
            if (upErr) throw new Error(upErr.message);
          }
          guarantorId = g.guarantor.existingId;
        } else if (g.guarantor?.data?.nome?.trim()) {
          const payload = {
            ...guarantorPayload(g.guarantor.data),
            created_by: context.userId,
          };
          const { data: inserted, error } = await supabase
            .from("rental_guarantors")
            .insert(payload as never)
            .select("*")
            .single();
          if (error) throw new Error(error.message);
          guarantorId = (inserted as unknown as GuarantorRow).id;
        }
      }
      resolved.push({ ...g, guarantorId });
    }
    const primaryGuarantee = resolved[0] ?? null;

    // 4. Contract (legacy columns = primary values for back-compat)
    const contractPayload = {
      created_by: context.userId,
      property_id: propertyId,
      tenant_id: primaryTenantId,
      guarantor_id: primaryGuarantee?.guarantorId ?? null,
      valor_mensal: Number(data.valorMensal),
      comissao_mensal: numOrNull(data.comissaoMensal),
      valor_caucao:
        primaryGuarantee?.tipo === "caucao" ? numOrNull(primaryGuarantee.valorCaucao) : null,
      garantia_tipo: primaryGuarantee?.tipo ?? "sem_garantia",
      seguro_seguradora:
        primaryGuarantee?.tipo === "seguro_fianca"
          ? orNull(primaryGuarantee.seguroSeguradora)
          : null,
      seguro_apolice:
        primaryGuarantee?.tipo === "seguro_fianca" ? orNull(primaryGuarantee.seguroApolice) : null,
      seguro_valor_mensal:
        primaryGuarantee?.tipo === "seguro_fianca"
          ? numOrNull(primaryGuarantee.seguroValorMensal)
          : null,
      data_inicio: data.dataInicio.slice(0, 10),
      data_fim: data.dataFim.slice(0, 10),
      dia_vencimento: data.diaVencimento,
      status: data.status,
      payment_status: data.paymentStatus ?? "pendente",
      proximo_vencimento:
        data.proximoVencimento ?? nextDueDate(data.dataInicio, data.diaVencimento),
      observacoes: orNull(data.observacoes),
      brand: data.brand ?? "cordial",
    };
    const { data: inserted, error: cErr } = await supabase
      .from("rental_contracts")
      .insert(contractPayload as never)
      .select("*")
      .single();
    if (cErr) throw new Error(cErr.message);
    const contractRow = inserted as unknown as ContractRow;

    // 5. Join rows — tenants
    const rctPayload = tenantIds.map((tid, i) => ({
      contract_id: contractRow.id,
      tenant_id: tid,
      is_primary: i === 0,
      position: i,
    }));
    if (rctPayload.length > 0) {
      const { error: rctErr } = await supabase
        .from("rental_contract_tenants")
        .insert(rctPayload as never);
      if (rctErr) throw new Error(rctErr.message);
    }

    // 6. Join rows — guarantees
    const rcgPayload = resolved.map((g, i) => ({
      contract_id: contractRow.id,
      guarantor_id: g.guarantorId,
      tipo: g.tipo,
      valor_caucao: g.tipo === "caucao" ? numOrNull(g.valorCaucao) : null,
      seguro_seguradora: g.tipo === "seguro_fianca" ? orNull(g.seguroSeguradora) : null,
      seguro_apolice: g.tipo === "seguro_fianca" ? orNull(g.seguroApolice) : null,
      seguro_valor_mensal: g.tipo === "seguro_fianca" ? numOrNull(g.seguroValorMensal) : null,
      conjuge: g.tipo === "fiador" ? sanitizeSpouse(g.conjuge) : null,
      is_primary: i === 0,
      position: i,
    }));
    if (rcgPayload.length > 0) {
      const { error: rcgErr } = await supabase
        .from("rental_contract_guarantors")
        .insert(rcgPayload as never);
      if (rcgErr) throw new Error(rcgErr.message);
    }

    const full = await enrichContracts(supabase as unknown as SupabaseCtx, [contractRow]);
    return full[0];
  });

// ============================ UPDATE ============================
export const updateRentalContract = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      id: string;
      contract?: Partial<{
        valorMensal: number;
        comissaoMensal: number | null;
        valorCaucao: number | null;
        dataInicio: string;
        dataFim: string;
        diaVencimento: number;
        status: RentalContractStatus;
        paymentStatus: RentalPaymentStatus;
        proximoVencimento: string | null;
        observacoes: string | null;
      }>;
      property?: Partial<RentalPropertyInput> & { id?: string };
      tenant?: Partial<RentalTenantInput> & { id?: string };
      guarantor?: (Partial<RentalGuarantorInput> & { id?: string }) | null;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const supabase = context.supabase;
    if (data.contract) {
      const patch: Record<string, unknown> = {};
      if (data.contract.valorMensal !== undefined)
        patch.valor_mensal = Number(data.contract.valorMensal);
      if (data.contract.comissaoMensal !== undefined)
        patch.comissao_mensal = numOrNull(data.contract.comissaoMensal);
      if (data.contract.valorCaucao !== undefined)
        patch.valor_caucao = numOrNull(data.contract.valorCaucao);
      if (data.contract.dataInicio !== undefined)
        patch.data_inicio = data.contract.dataInicio.slice(0, 10);
      if (data.contract.dataFim !== undefined) patch.data_fim = data.contract.dataFim.slice(0, 10);
      if (data.contract.diaVencimento !== undefined)
        patch.dia_vencimento = data.contract.diaVencimento;
      if (data.contract.status !== undefined) patch.status = data.contract.status;
      if (data.contract.paymentStatus !== undefined)
        patch.payment_status = data.contract.paymentStatus;
      if (data.contract.proximoVencimento !== undefined)
        patch.proximo_vencimento = data.contract.proximoVencimento;
      if (data.contract.observacoes !== undefined)
        patch.observacoes = orNull(data.contract.observacoes);
      if (Object.keys(patch).length > 0) {
        const { error } = await supabase
          .from("rental_contracts")
          .update(patch as never)
          .eq("id", data.id);
        if (error) throw new Error(error.message);
      }
    }
    if (data.property?.id) {
      const { id, ...rest } = data.property;
      const patch = propertyPayload({
        apelido: rest.apelido ?? "",
        tipo: (rest.tipo as RentalPropertyType) ?? "apartamento",
        logradouro: rest.logradouro ?? "",
        numero: rest.numero ?? null,
        complemento: rest.complemento ?? null,
        bairro: rest.bairro ?? null,
        cidade: rest.cidade ?? null,
        uf: rest.uf ?? null,
        cep: rest.cep ?? null,
        quartos: rest.quartos ?? null,
        banheiros: rest.banheiros ?? null,
        vagas: rest.vagas ?? null,
        areaM2: rest.areaM2 ?? null,
        valorSugerido: rest.valorSugerido ?? null,
        status: (rest.status as RentalPropertyStatus) ?? "disponivel",
        observacoes: rest.observacoes ?? null,
        brand: (rest.brand as RentalBrand) ?? "cordial",
        proprietarioNome: rest.proprietarioNome ?? null,
        proprietarioCpf: rest.proprietarioCpf ?? null,
        proprietarioEmail: rest.proprietarioEmail ?? null,
        proprietarioTelefone: rest.proprietarioTelefone ?? null,
      });
      const { error } = await supabase
        .from("rental_properties")
        .update(patch as never)
        .eq("id", id);
      if (error) throw new Error(error.message);
    }
    if (data.tenant?.id) {
      const { id, ...rest } = data.tenant;
      const patch = tenantPayload({
        nome: rest.nome ?? "",
        cpfCnpj: rest.cpfCnpj ?? null,
        telefone: rest.telefone ?? "",
        email: rest.email ?? null,
        dataNascimento: rest.dataNascimento ?? null,
        endereco: rest.endereco ?? null,
        profissao: rest.profissao ?? null,
        rendaAproximada: rest.rendaAproximada ?? null,
        observacoes: rest.observacoes ?? null,
      });
      const { error } = await supabase
        .from("rental_tenants")
        .update(patch as never)
        .eq("id", id);
      if (error) throw new Error(error.message);
    }
    if (data.guarantor?.id) {
      const { id, ...rest } = data.guarantor;
      const patch = guarantorPayload({
        nome: rest.nome ?? "",
        cpfCnpj: rest.cpfCnpj ?? null,
        telefone: rest.telefone ?? null,
        email: rest.email ?? null,
        endereco: rest.endereco ?? null,
        profissao: rest.profissao ?? null,
        vinculo: rest.vinculo ?? null,
        observacoes: rest.observacoes ?? null,
      });
      const { error } = await supabase
        .from("rental_guarantors")
        .update(patch as never)
        .eq("id", id);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

// ============================ CLOSE / RENEW / PAY ============================
export const closeRentalContract = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    const today = new Date().toISOString().slice(0, 10);
    const { error } = await context.supabase
      .from("rental_contracts")
      .update({ status: "encerrado", data_encerramento: today } as never)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const renewRentalContract = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; novaDataFim: string }) => d)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("rental_contracts")
      .update({ data_fim: data.novaDataFim.slice(0, 10), status: "ativo" } as never)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const markRentalPaymentPaid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; expectedDueDate: string | null }) => d)
  .handler(async ({ data, context }) => {
    const { data: row, error: rErr } = await context.supabase
      .from("rental_contracts")
      // The reference column also fails closed before the reviewed migration exists.
      .select("dia_vencimento,proximo_vencimento,updated_at,last_payment_reference_id")
      .eq("id", data.id)
      .single();
    if (rErr)
      throw new Error(
        "Não foi possível preparar a baixa com sua referência histórica. Solicite suporte.",
      );
    const r = row as unknown as {
      dia_vencimento: number;
      proximo_vencimento: string | null;
      updated_at: string;
      last_payment_reference_id: string | null;
    };
    if (!data.expectedDueDate || data.expectedDueDate !== r.proximo_vencimento) {
      throw new Error(
        "Esta ocorrência foi alterada ou já recebeu baixa. Atualize a ficha antes de continuar.",
      );
    }
    const next = nextPaymentDueDate(r.proximo_vencimento, r.dia_vencimento);
    // One conditional UPDATE: the database trigger stores OLD values and the
    // occurrence reference in the same transaction that advances the due date.
    const { data: updated, error } = await context.supabase
      .from("rental_contracts")
      .update({ payment_status: "pago", proximo_vencimento: next } as never)
      .eq("id", data.id)
      .eq("proximo_vencimento", data.expectedDueDate)
      .eq("updated_at", r.updated_at)
      .select("id,last_payment_reference_id")
      .maybeSingle();
    if (error)
      throw new Error(
        "Não foi possível registrar a baixa e preservar sua referência. Tente novamente.",
      );
    if (!updated)
      throw new Error(
        "Esta ocorrência foi alterada ou já recebeu baixa. Atualize a ficha antes de continuar.",
      );
    assertPaymentReferenceRecorded(
      r.last_payment_reference_id,
      (updated as { last_payment_reference_id: string | null }).last_payment_reference_id,
    );
    return { ok: true, proximoVencimento: next };
  });

async function loadDeletionImpact(contractId: string, userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc(
    "rental_contract_deletion_impact" as never,
    { p_contract: contractId, p_actor: userId } as never,
  );
  if (error) {
    console.error("[rentalDeletionImpact] falhou", error.code);
    throw new Error(translateDeletionError(error));
  }
  return parseDeletionImpact(data);
}

export const getRentalContractDeletionImpact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    // The user must at least see the folder through their own access rules.
    const { data: visible, error } = await context.supabase
      .from("rental_contracts")
      .select("id")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error("Não foi possível conferir esta pasta agora. Tente novamente.");
    if (!visible) return { ...parseDeletionImpact({ found: false }), reasons: [DELETE_NOT_FOUND] };
    const impact = await loadDeletionImpact(data.id, context.userId);
    return { ...impact, reasons: deletionBlockReasons(impact) };
  });

export const deleteRentalContract = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({ id: z.string().uuid(), confirmSignedInspection: z.boolean().optional() })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: visible, error: visibleError } = await context.supabase
      .from("rental_contracts")
      .select("id")
      .eq("id", data.id)
      .maybeSingle();
    if (visibleError) throw new Error(translateDeletionError(visibleError));
    if (!visible) throw new Error(DELETE_NOT_FOUND);

    const impact = await loadDeletionImpact(data.id, context.userId);
    const reasons = deletionBlockReasons(impact);
    if (reasons.length) throw new Error(reasons.join(" "));
    if (needsReinforcedConfirmation(impact) && !data.confirmSignedInspection)
      throw new Error(DELETE_CONFIRM_SIGNED);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error } = await supabaseAdmin.rpc(
      "rental_contract_delete_cascade" as never,
      {
        p_contract: data.id,
        p_actor: context.userId,
        p_allow_signed_inspection: Boolean(data.confirmSignedInspection),
      } as never,
    );
    if (error) {
      console.error("[deleteRentalContract] recusado", error.code);
      throw new Error(translateDeletionError(error));
    }
    const r = (result ?? {}) as {
      deleted?: boolean;
      storage?: Record<string, string[]>;
      drive?: { files?: string[]; folders?: string[] };
    };
    if (r.deleted !== true) throw new Error(DELETE_NOT_FOUND);

    // Best effort after commit: a failure here never undoes the deletion.
    for (const [bucket, paths] of Object.entries(r.storage ?? {})) {
      const list = (paths ?? []).filter(Boolean);
      for (let i = 0; i < list.length; i += 100) {
        const { error: rmError } = await supabaseAdmin.storage.from(bucket).remove(list.slice(i, i + 100));
        if (rmError) console.error("[deleteRentalContract] limpeza de arquivos falhou", bucket);
      }
    }
    const driveIds = [...(r.drive?.files ?? []), ...(r.drive?.folders ?? [])];
    if (driveIds.length) {
      try {
        const { moveToTrash, logAudit } = await import("@/lib/google-drive/drive.server");
        for (const fileId of driveIds) {
          try {
            await moveToTrash(fileId);
          } catch {
            await logAudit({
              contractId: null,
              userId: context.userId,
              action: "contract_delete_drive_trash",
              result: "error",
              error: "Falha ao mover item do Drive para a lixeira",
            }).catch(() => undefined);
          }
        }
      } catch (e) {
        console.error("[deleteRentalContract] Drive indisponível", e instanceof Error ? e.name : "erro");
      }
    }
    return { ok: true as const };
  });

export const findDuplicateRentalContracts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        brand: z.string().min(1).max(20),
        logradouro: z.string().max(300),
        numero: z.string().max(40).nullable(),
        bairro: z.string().max(200).nullable(),
        tenantNames: z.array(z.string().max(300)).max(20),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("rental_contracts")
      .select(
        "id,brand,status,property:rental_properties!rental_contracts_property_id_fkey(logradouro,numero,bairro),tenant:rental_tenants!rental_contracts_tenant_id_fkey(nome),tenants:rental_contract_tenants(tenant:rental_tenants!rental_contract_tenants_tenant_id_fkey(nome))",
      )
      .eq("brand", data.brand as never)
      .limit(1000);
    if (error) return { duplicates: [] as { id: string; status: string }[] };
    type Row = {
      id: string;
      brand: string;
      status: string;
      property: { logradouro: string; numero: string | null; bairro: string | null } | null;
      tenant: { nome: string } | null;
      tenants: { tenant: { nome: string } | null }[] | null;
    };
    const candidates = ((rows ?? []) as unknown as Row[])
      .filter((row) => row.property)
      .map((row) => ({
        id: row.id,
        brand: row.brand,
        status: row.status,
        logradouro: row.property!.logradouro,
        numero: row.property!.numero,
        bairro: row.property!.bairro,
        tenantNames: [row.tenant?.nome, ...(row.tenants ?? []).map((t) => t.tenant?.nome)].filter(
          (n): n is string => Boolean(n),
        ),
      }));
    return {
      duplicates: findDuplicateRentals(data, candidates).map((c) => ({ id: c.id, status: c.status })),
    };
  });

// ============================ DOCUMENTS ============================
const DOCS_BUCKET = "rental-documents";
const MAX_DOC_BYTES = 50 * 1024 * 1024; // 50 MB
const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

type DocRow = {
  id: string;
  contract_id: string;
  file_path: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  category: string | null;
  created_at: string;
  drive_file_id?: string | null;
  drive_web_view_url?: string | null;
  drive_sync_status?: string | null;
  drive_last_error?: string | null;
  drive_last_synced_at?: string | null;
  reviewed_at?: string | null;
  review_revision?: string | null;
  source_revision?: string | null;
  origin?: "externo" | "gerado";
  signed_at?: string | null;
};

type RentalDocCategory =
  | "contrato_aluguel"
  | "termo_vistoria"
  | "checklist_aluguel"
  | "apolice_seguro_fianca"
  | "outro"
  | "nota_fiscal";

const RENTAL_DOC_CATS = new Set<RentalDocCategory>([
  "contrato_aluguel",
  "termo_vistoria",
  "checklist_aluguel",
  "apolice_seguro_fianca",
  "outro",
  "nota_fiscal",
]);

function normalizeRentalCategory(v: string | null | undefined): RentalDocCategory {
  return v && RENTAL_DOC_CATS.has(v as RentalDocCategory) ? (v as RentalDocCategory) : "outro";
}

async function signDoc(
  supabase: import("@supabase/supabase-js").SupabaseClient,
  filePath: string,
): Promise<string | null> {
  const { data } = await supabase.storage.from(DOCS_BUCKET).createSignedUrl(filePath, 60 * 60);
  return data?.signedUrl ?? null;
}

export const listRentalContractDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { contractId: string }) => d)
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("rental_contract_documents")
      .select(
        "id,contract_id,file_path,file_name,mime_type,size_bytes,category,created_at,drive_file_id,drive_web_view_url,drive_sync_status,drive_last_error,drive_last_synced_at,reviewed_at,review_revision,source_revision,origin,signed_at",
      )
      .eq("contract_id", data.contractId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const list = (rows ?? []) as unknown as DocRow[];
    const revision = list.some((doc) => doc.reviewed_at)
      ? await readRentalDataRevision(context.supabase, data.contractId)
      : null;
    const withUrls = await Promise.all(
      list.map(async (r) => ({
        id: r.id,
        contractId: r.contract_id,
        fileName: r.file_name,
        filePath: r.file_path,
        mimeType: r.mime_type,
        sizeBytes: r.size_bytes,
        category: normalizeRentalCategory(r.category),
        url: await signDoc(context.supabase, r.file_path),
        createdAt: r.created_at,
        driveFileId: r.drive_file_id ?? null,
        driveUrl: r.drive_web_view_url ?? null,
        driveSyncStatus: (r.drive_sync_status ?? "not_enabled") as string,
        driveLastError: r.drive_last_error ?? null,
        driveLastSyncedAt: r.drive_last_synced_at ?? null,
        reviewedAt: r.reviewed_at ?? null,
        reviewCurrent: !!r.reviewed_at && revision !== null && r.review_revision === revision,
        origin: r.origin ?? "externo",
        signedAt: r.signed_at ?? null,
        sourceRevision: r.source_revision ?? null,
      })),
    );
    return withUrls;
  });

export const uploadRentalContractDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      contractId: string;
      fileName: string;
      mimeType: string;
      base64: string;
      category?: RentalDocCategory;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const supabase = context.supabase;
    if (!data.contractId) throw new Error("Contrato inválido.");
    if (!data.fileName?.trim()) throw new Error("Nome do arquivo inválido.");
    const mime = (data.mimeType || "application/octet-stream").toLowerCase();
    if (!ALLOWED_MIME.has(mime))
      throw new Error("Tipo de arquivo não permitido. Envie PDF, imagem ou documento.");

    // Verify caller can access this contract (RLS on select enforces the same rule).
    const { data: contractRow, error: cErr } = await supabase
      .from("rental_contracts")
      .select("id")
      .eq("id", data.contractId)
      .maybeSingle();
    if (cErr) throw new Error(cErr.message);
    if (!contractRow) throw new Error("Contrato não encontrado.");

    const raw = data.base64.includes(",") ? data.base64.split(",")[1] : data.base64;
    const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
    if (bytes.byteLength === 0) throw new Error("Arquivo vazio.");
    if (bytes.byteLength > MAX_DOC_BYTES) throw new Error("Arquivo excede 50 MB.");

    const safeName = data.fileName.replace(/[^\w.-]+/g, "_").slice(0, 120);
    const filePath = `${data.contractId}/${crypto.randomUUID()}-${safeName}`;
    const category = normalizeRentalCategory(data.category ?? null);

    const { error: upErr } = await supabase.storage
      .from(DOCS_BUCKET)
      .upload(filePath, bytes, { contentType: mime, upsert: false });
    if (upErr) throw new Error(upErr.message);

    const { data: inserted, error: insErr } = await supabase
      .from("rental_contract_documents")
      .insert({
        contract_id: data.contractId,
        file_path: filePath,
        file_name: safeName,
        mime_type: mime,
        size_bytes: bytes.byteLength,
        category,
        uploaded_by: context.userId,
      } as never)
      .select("id,contract_id,file_path,file_name,mime_type,size_bytes,category,created_at")
      .single();
    if (insErr) {
      await supabase.storage.from(DOCS_BUCKET).remove([filePath]);
      throw new Error(insErr.message);
    }
    const r = inserted as unknown as DocRow;
    return {
      id: r.id,
      contractId: r.contract_id,
      fileName: r.file_name,
      filePath: r.file_path,
      mimeType: r.mime_type,
      sizeBytes: r.size_bytes,
      category: normalizeRentalCategory(r.category),
      url: await signDoc(supabase, r.file_path),
      createdAt: r.created_at,
    };
  });

export const registerRentalContractDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      contractId: string;
      fileName: string;
      filePath: string;
      mimeType: string;
      sizeBytes: number;
      category?: RentalDocCategory;
      origin?: "gerado" | "externo";
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const supabase = context.supabase;
    if (!data.contractId) throw new Error("Contrato inválido.");
    if (!data.fileName?.trim()) throw new Error("Nome do arquivo inválido.");
    if (!data.filePath?.trim()) throw new Error("Caminho do arquivo inválido.");
    const mime = (data.mimeType || "application/octet-stream").toLowerCase();
    if (!ALLOWED_MIME.has(mime))
      throw new Error("Tipo de arquivo não permitido. Envie PDF, imagem ou documento.");
    if (!Number.isFinite(data.sizeBytes) || data.sizeBytes <= 0) throw new Error("Arquivo vazio.");
    if (data.sizeBytes > MAX_DOC_BYTES) throw new Error("Arquivo excede 50 MB.");

    // Ensure filePath belongs to this contract (matches storage RLS convention).
    const prefix = `${data.contractId}/`;
    if (!data.filePath.startsWith(prefix))
      throw new Error("Caminho do arquivo não pertence ao contrato.");

    // Verify caller can access this contract (RLS on select enforces the same rule).
    const { data: contractRow, error: cErr } = await supabase
      .from("rental_contracts")
      .select("id")
      .eq("id", data.contractId)
      .maybeSingle();
    if (cErr) throw new Error(cErr.message);
    if (!contractRow) {
      await supabase.storage.from(DOCS_BUCKET).remove([data.filePath]);
      throw new Error("Contrato não encontrado.");
    }

    const safeName = data.fileName.replace(/[^\w.-]+/g, "_").slice(0, 120);
    const category = normalizeRentalCategory(data.category ?? null);

    // Idempotente: reenvio do mesmo arquivo (após 504) devolve o registro existente.
    const { data: existing } = await supabase
      .from("rental_contract_documents")
      .select("id,contract_id,file_path,file_name,mime_type,size_bytes,category,created_at")
      .eq("file_path", data.filePath)
      .maybeSingle();
    if (existing) {
      const e = existing as unknown as DocRow;
      return {
        id: e.id,
        contractId: e.contract_id,
        fileName: e.file_name,
        filePath: e.file_path,
        mimeType: e.mime_type,
        sizeBytes: e.size_bytes,
        category: normalizeRentalCategory(e.category),
        url: await signDoc(supabase, e.file_path),
        createdAt: e.created_at,
        driveFileId: null,
        driveUrl: null,
        driveMimeType: null,
        driveSyncStatus: "not_enabled",
        driveLastError: null,
        driveLastSyncedAt: null,
      };
    }

    const { data: inserted, error: insErr } = await supabase
      .from("rental_contract_documents")
      .insert({
        contract_id: data.contractId,
        file_path: data.filePath,
        file_name: safeName,
        mime_type: mime,
        size_bytes: data.sizeBytes,
        category,
        origin: data.origin === "gerado" && category === "contrato_aluguel" ? "gerado" : "externo",
        uploaded_by: context.userId,
      } as never)
      .select("id,contract_id,file_path,file_name,mime_type,size_bytes,category,created_at")
      .single();
    if (insErr) {
      await supabase.storage.from(DOCS_BUCKET).remove([data.filePath]);
      throw new Error(insErr.message);
    }
    const r = inserted as unknown as DocRow;

    // Best-effort Google Drive sync if enabled for this contract.
    let driveMeta: {
      driveFileId: string | null;
      driveUrl: string | null;
      driveMimeType: string | null;
      driveSyncStatus: string;
      driveLastError: string | null;
      driveLastSyncedAt: string | null;
    } = {
      driveFileId: null,
      driveUrl: null,
      driveMimeType: null,
      driveSyncStatus: "not_enabled",
      driveLastError: null,
      driveLastSyncedAt: null,
    };
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: folder } = await supabaseAdmin
        .from("rental_drive_folders")
        .select("folder_id,sync_enabled")
        .eq("contract_id", data.contractId)
        .maybeSingle();
      const f = folder as unknown as {
        folder_id: string;
        sync_enabled: boolean;
      } | null;
      if (f?.sync_enabled) {
        const { uploadFileToFolder, logAudit } = await import("@/lib/google-drive/drive.server");
        const { data: fileBlob, error: dlErr } = await supabaseAdmin.storage
          .from(DOCS_BUCKET)
          .download(data.filePath);
        if (dlErr || !fileBlob) throw new Error(dlErr?.message || "Falha ao ler storage.");
        const bytes = new Uint8Array(await fileBlob.arrayBuffer());
        const uploaded = await uploadFileToFolder({
          folderId: f.folder_id,
          name: safeName,
          mimeType: mime,
          bytes,
        });
        driveMeta = {
          driveFileId: uploaded.id,
          driveUrl: uploaded.webViewLink,
          driveMimeType: uploaded.mimeType,
          driveSyncStatus: "synced",
          driveLastError: null,
          driveLastSyncedAt: new Date().toISOString(),
        };
        await supabaseAdmin
          .from("rental_contract_documents")
          .update({
            drive_file_id: uploaded.id,
            drive_web_view_url: uploaded.webViewLink,
            drive_mime_type: uploaded.mimeType,
            drive_sync_status: "synced",
            drive_last_synced_at: driveMeta.driveLastSyncedAt,
            drive_last_error: null,
          })
          .eq("id", r.id);
        await logAudit({
          contractId: data.contractId,
          documentId: r.id,
          userId: context.userId,
          action: "document_upload",
          result: "ok",
          destination: uploaded.id,
        });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      driveMeta = {
        driveFileId: null,
        driveUrl: null,
        driveMimeType: null,
        driveSyncStatus: "failed",
        driveLastError: msg.slice(0, 500),
        driveLastSyncedAt: null,
      };
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        await supabaseAdmin
          .from("rental_contract_documents")
          .update({
            drive_sync_status: "failed",
            drive_last_error: driveMeta.driveLastError,
          })
          .eq("id", r.id);
      } catch (err) {
        console.error("[registerRentalContractDocument] update drive status fail", err);
      }
    }

    return {
      id: r.id,
      contractId: r.contract_id,
      fileName: r.file_name,
      filePath: r.file_path,
      mimeType: r.mime_type,
      sizeBytes: r.size_bytes,
      category: normalizeRentalCategory(r.category),
      url: await signDoc(supabase, r.file_path),
      createdAt: r.created_at,
      ...driveMeta,
    };
  });

export const deleteRentalContractDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; scope?: "both" | "cloud" | "drive" }) => d)
  .handler(async ({ data, context }) => {
    const scope = data.scope ?? "both";
    const { data: row, error } = await context.supabase
      .from("rental_contract_documents")
      .select("id,contract_id,file_path,drive_file_id,category")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Documento não encontrado.");
    const r = row as unknown as {
      id: string;
      contract_id: string;
      file_path: string;
      drive_file_id: string | null;
    };

    if (scope !== "drive" && row.category === "termo_vistoria") {
      const { data: use, error: useError } = await context.supabase.rpc(
        "rental_external_term_object_protected" as never,
        { p_path: r.file_path } as never,
      );
      if (useError) throw new Error("Não foi possível conferir se este anexo está vinculado.");
      if (use) throw new Error("Este PDF é o original de uma vistoria conferida e deve ser preservado.");
    }

    // Trash on Drive first (best-effort) if requested.
    if ((scope === "both" || scope === "drive") && r.drive_file_id) {
      try {
        const { moveToTrash, logAudit } = await import("@/lib/google-drive/drive.server");
        await moveToTrash(r.drive_file_id);
        await logAudit({
          contractId: r.contract_id,
          documentId: r.id,
          userId: context.userId,
          action: "document_trash",
          result: "ok",
        });
      } catch (e) {
        console.error("[deleteRentalContractDocument] drive trash falhou", e);
      }
    }

    if (scope === "drive") {
      // Keep cloud copy; just clear drive metadata.
      await context.supabase
        .from("rental_contract_documents")
        .update({
          drive_file_id: null,
          drive_web_view_url: null,
          drive_sync_status: "cloud_only",
        } as never)
        .eq("id", r.id);
      return { ok: true };
    }

    const { error: delErr } = await context.supabase
      .from("rental_contract_documents")
      .delete()
      .eq("id", r.id);
    if (delErr) throw new Error(delErr.message);
    await context.supabase.storage.from(DOCS_BUCKET).remove([r.file_path]);
    return { ok: true };
  });

// ============================ REPLACE (edit full contract) ============================
/**
 * Rebuild a contract entirely: base fields + tenants + guarantees.
 * Wipes join rows for the contract and re-inserts from input. Creates
 * new tenants/guarantors on the fly when `existingId` is not provided.
 */
export const replaceRentalContract = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: RentalContractInput & { contractId: string }) => d)
  .handler(async ({ data, context }): Promise<RentalContractFull> => {
    if (!data.contractId) throw new Error("Contrato inválido para edição.");
    validateInput(data);
    const supabase = context.supabase;
    const tenantsIn = normalizeTenants(data);
    const guaranteesIn = normalizeGuarantees(data);

    // 1. Property (allow swap, re-edit, or owner update on existing)
    let propertyId = data.property.existingId ?? null;
    if (!propertyId) {
      const payload = { ...propertyPayload(data.property.data!), created_by: context.userId };
      const { data: inserted, error } = await supabase
        .from("rental_properties")
        .insert(payload as never)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      propertyId = (inserted as unknown as RentalPropertyRow).id;
    } else if (data.property.data) {
      // Update owner (and other editable) fields on the existing property row.
      const patch = propertyPayload(data.property.data);
      const { error } = await supabase
        .from("rental_properties")
        .update(patch as never)
        .eq("id", propertyId);
      if (error) throw new Error(error.message);
    }

    // 2. Tenants (resolve, insert, or update-in-place)
    const tenantIds: string[] = [];
    for (const t of tenantsIn) {
      if (t.existingId) {
        if (t.data && t.data.nome?.trim()) {
          const { error: upErr } = await supabase
            .from("rental_tenants")
            .update(tenantPayload(t.data) as never)
            .eq("id", t.existingId);
          if (upErr) throw new Error(upErr.message);
        }
        tenantIds.push(t.existingId);
      } else {
        const payload = { ...tenantPayload(t.data!), created_by: context.userId };
        const { data: inserted, error } = await supabase
          .from("rental_tenants")
          .insert(payload as never)
          .select("*")
          .single();
        if (error) throw new Error(error.message);
        tenantIds.push((inserted as unknown as TenantRow).id);
      }
    }
    const primaryTenantId = tenantIds[0];

    // 3. Guarantees: resolve fiador guarantors
    type ResolvedGuarantee = RentalContractGuaranteeInput & { guarantorId: string | null };
    const resolved: ResolvedGuarantee[] = [];
    for (const g of guaranteesIn) {
      let guarantorId: string | null = null;
      if (g.tipo === "fiador") {
        if (g.guarantor?.existingId) {
          if (g.guarantor.data && g.guarantor.data.nome?.trim()) {
            const { error: upErr } = await supabase
              .from("rental_guarantors")
              .update(guarantorPayload(g.guarantor.data) as never)
              .eq("id", g.guarantor.existingId);
            if (upErr) throw new Error(upErr.message);
          }
          guarantorId = g.guarantor.existingId;
        } else if (g.guarantor?.data?.nome?.trim()) {
          const payload = { ...guarantorPayload(g.guarantor.data), created_by: context.userId };
          const { data: inserted, error } = await supabase
            .from("rental_guarantors")
            .insert(payload as never)
            .select("*")
            .single();
          if (error) throw new Error(error.message);
          guarantorId = (inserted as unknown as GuarantorRow).id;
        }
      }
      resolved.push({ ...g, guarantorId });
    }
    const primaryGuarantee = resolved[0] ?? null;

    // 4. Update contract base row
    const patch = {
      ...(data.templateOptions
        ? { template_options: templateOptionsSchema.parse(data.templateOptions) }
        : {}),
      property_id: propertyId,
      tenant_id: primaryTenantId,
      guarantor_id: primaryGuarantee?.guarantorId ?? null,
      valor_mensal: Number(data.valorMensal),
      comissao_mensal: numOrNull(data.comissaoMensal),
      valor_caucao:
        primaryGuarantee?.tipo === "caucao" ? numOrNull(primaryGuarantee.valorCaucao) : null,
      garantia_tipo: primaryGuarantee?.tipo ?? "sem_garantia",
      seguro_seguradora:
        primaryGuarantee?.tipo === "seguro_fianca"
          ? orNull(primaryGuarantee.seguroSeguradora)
          : null,
      seguro_apolice:
        primaryGuarantee?.tipo === "seguro_fianca" ? orNull(primaryGuarantee.seguroApolice) : null,
      seguro_valor_mensal:
        primaryGuarantee?.tipo === "seguro_fianca"
          ? numOrNull(primaryGuarantee.seguroValorMensal)
          : null,
      data_inicio: data.dataInicio.slice(0, 10),
      data_fim: data.dataFim.slice(0, 10),
      dia_vencimento: data.diaVencimento,
      status: data.status,
      payment_status: data.paymentStatus ?? "pendente",
      proximo_vencimento:
        data.proximoVencimento ?? nextDueDate(data.dataInicio, data.diaVencimento),
      observacoes: orNull(data.observacoes),
      brand: data.brand ?? "cordial",
    };
    const { data: updated, error: uErr } = await supabase
      .from("rental_contracts")
      .update(patch as never)
      .eq("id", data.contractId)
      .select("*")
      .single();
    if (uErr) throw new Error(uErr.message);
    const contractRow = updated as unknown as ContractRow;

    // 5. Rebuild join rows — tenants
    const { error: delTErr } = await supabase
      .from("rental_contract_tenants")
      .delete()
      .eq("contract_id", contractRow.id);
    if (delTErr) throw new Error(delTErr.message);
    const rctPayload = tenantIds.map((tid, i) => ({
      contract_id: contractRow.id,
      tenant_id: tid,
      is_primary: i === 0,
      position: i,
    }));
    if (rctPayload.length > 0) {
      const { error: rctErr } = await supabase
        .from("rental_contract_tenants")
        .insert(rctPayload as never);
      if (rctErr) throw new Error(rctErr.message);
    }

    // 6. Rebuild join rows — guarantees
    const { error: delGErr } = await supabase
      .from("rental_contract_guarantors")
      .delete()
      .eq("contract_id", contractRow.id);
    if (delGErr) throw new Error(delGErr.message);
    const rcgPayload = resolved.map((g, i) => ({
      contract_id: contractRow.id,
      guarantor_id: g.guarantorId,
      tipo: g.tipo,
      valor_caucao: g.tipo === "caucao" ? numOrNull(g.valorCaucao) : null,
      seguro_seguradora: g.tipo === "seguro_fianca" ? orNull(g.seguroSeguradora) : null,
      seguro_apolice: g.tipo === "seguro_fianca" ? orNull(g.seguroApolice) : null,
      seguro_valor_mensal: g.tipo === "seguro_fianca" ? numOrNull(g.seguroValorMensal) : null,
      conjuge: g.tipo === "fiador" ? sanitizeSpouse(g.conjuge) : null,
      is_primary: i === 0,
      position: i,
    }));
    if (rcgPayload.length > 0) {
      const { error: rcgErr } = await supabase
        .from("rental_contract_guarantors")
        .insert(rcgPayload as never);
      if (rcgErr) throw new Error(rcgErr.message);
    }

    const full = await enrichContracts(supabase as unknown as SupabaseCtx, [contractRow]);
    return full[0];
  });

// ============================ VISTORIA DE ENTRADA ============================

/**
 * Situation of a contract's entry inspection: whether the attached contract was
 * reviewed, and whether an entry inspection was already opened. Read with the
 * caller's own access rules — no contract becomes visible here that was not
 * visible before.
 */
export const getContractEntryInspectionState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { contractId: string }) => d)
  .handler(async ({ data, context }) => {
    if (!data.contractId) throw new Error("Contrato inválido.");
    return loadContractEntryInspectionState(context.supabase, data.contractId);
  });

/** Marks the attached rental-contract document as reviewed (or undoes the mark). */
export const setRentalContractDocumentReviewed = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { documentId: string; reviewed: boolean }) => d)
  .handler(async ({ data, context }) => {
    const supabase = context.supabase;
    const { data: row, error: readError } = await supabase
      .from("rental_contract_documents")
      .select("id,contract_id,category")
      .eq("id", data.documentId)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!row) throw new Error("Documento não encontrado.");
    if (!canReviewContractDocument(row.category)) {
      throw new Error("Só o documento do contrato de aluguel pode ser marcado como conferido.");
    }

    await assertRentalWorkflowAccess(supabase, row.contract_id);
    const revision = await readRentalDataRevision(supabase, row.contract_id);
    return confirmWorkflowFile(context.userId, row.contract_id, row.id, revision, data.reviewed);
  });

type RentalClient = import("@supabase/supabase-js").SupabaseClient<
  import("@/integrations/supabase/types").Database
>;

type WorkflowDraftRow = {
  id: string;
  input: unknown;
  revision: number;
  updated_at: string;
  brand: RentalBrand;
};

function requireResult<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

async function loadWorkspaceDraft(
  sb: RentalClient,
  id: string,
): Promise<RentalWorkspaceDraft | null> {
  const row = requireResult(
    await sb
      .from("rental_workspace_drafts" as never)
      .select("id,input,revision,updated_at")
      .eq("id", id)
      .maybeSingle(),
  ) as WorkflowDraftRow | null;
  if (!row) return null;
  return {
    id: row.id,
    revision: row.revision,
    input: rentalWorkspaceSchema.parse(row.input),
    updatedAt: row.updated_at,
  };
}

export const getRentalWorkspaceDraft = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.uuid() }))
  .handler(({ data, context }) => loadWorkspaceDraft(context.supabase, data.id));

export const listRentalWorkspaceDrafts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const rows = (requireResult(
      await context.supabase
        .from("rental_workspace_drafts" as never)
        .select("id,input,brand,updated_at")
        .order("updated_at", { ascending: false }),
    ) ?? []) as unknown as WorkflowDraftRow[];
    return rows.map(({ id, input, brand, updated_at }) => {
      const entry = rentalWorkspaceSchema.parse(input);
      return {
        id,
        brand,
        name: entry.property.data.apelido.trim() || entry.property.data.logradouro.trim(),
        updatedAt: updated_at,
      };
    });
  });

export const saveRentalWorkspaceDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.uuid(),
      revision: z.number().int().nonnegative(),
      input: rentalWorkspaceSchema,
    }),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const revision = requireResult(
      await supabaseAdmin.rpc(
        "rental_save_workspace_draft" as never,
        {
          p_actor: context.userId,
          p_id: data.id,
          p_revision: data.revision,
          p_input: data.input,
        } as never,
      ),
    ) as unknown as number;
    return { id: data.id, revision };
  });

export const prepareRentalContractPreview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.uuid(),
      draft: z.boolean(),
      revision: z.number().int().optional(),
      template: templateOptionsSchema,
    }),
  )
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    await assertRentalWorkflowAccess(sb, data.id, data.draft);
    const insurersPromise = sb
      .from("rental_insurers")
      .select("id,nome,brands,clause_template,active");
    let input: RentalWorkspaceInput;
    let revision: string;
    if (data.draft) {
      const draft = await loadWorkspaceDraft(sb, data.id);
      if (!draft || draft.revision !== data.revision)
        throw new Error("Salve a revisão atual do rascunho.");
      input = draft.input;
      revision = String(draft.revision);
    } else {
      const currentRevision = await readRentalDataRevision(sb, data.id);
      const row = requireResult(
        await sb.from("rental_contracts").select("*").eq("id", data.id).single(),
      ) as unknown as ContractRow;
      const [contract] = await enrichContracts(sb as unknown as SupabaseCtx, [row]);
      if (!contract) throw new Error("Aluguel não encontrado.");
      input = { ...workspaceInputFromContract(contract), template: data.template };
      // Validate before saving a change to the reviewed data.
      const insurers = (requireResult(await insurersPromise) ?? []).map((r) => ({
        id: r.id,
        nome: r.nome,
        brands: r.brands,
        clauseTemplate: r.clause_template,
        active: r.active,
      }));
      const review = contractWorkflowReview(input, CONTRACT_TEMPLATES, insurers);
      if (review.issues.length || !review.text)
        throw new Error(review.issues[0]?.label || "Modelo indisponível.");
      if (currentRevision !== (await readRentalDataRevision(sb, data.id))) {
        throw new Error("O aluguel mudou em outra tela. Reabra a ficha para revisar.");
      }
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const updated = requireResult(
        await supabaseAdmin.rpc(
          "rental_save_template_options" as never,
          {
            p_actor: context.userId,
            p_id: data.id,
            p_revision: currentRevision,
            p_options: data.template,
          } as never,
        ),
      ) as unknown as string;
      return { ...review, revision: updated };
    }
    const insurers = (requireResult(await insurersPromise) ?? []).map((r) => ({
      id: r.id,
      nome: r.nome,
      brands: r.brands,
      clauseTemplate: r.clause_template,
      active: r.active,
    }));
    const review = contractWorkflowReview(input, CONTRACT_TEMPLATES, insurers);
    if (review.issues.length || !review.text)
      throw new Error(review.issues[0]?.label || "Modelo indisponível.");
    return { ...review, revision };
  });

const workflowFileInput = z.object({
  contractId: z.uuid(),
  draft: z.boolean(),
  revision: z.string().max(90),
  filePath: z.string().max(280),
  fileName: z.string().trim().min(1).max(240),
  mimeType: z.string().max(160),
  sizeBytes: z.number().int().positive().max(MAX_DOC_BYTES),
  category: z.enum([
    "contrato_aluguel",
    "termo_vistoria",
    "checklist_aluguel",
    "apolice_seguro_fianca",
    "outro",
  ]),
  origin: z.enum(["gerado", "externo"]),
});

export const registerRentalWorkflowFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(workflowFileInput)
  .handler(async ({ data, context }) => {
    if (!ALLOWED_MIME.has(data.mimeType.toLowerCase()))
      throw new Error("Tipo de arquivo não permitido.");
    if (
      data.origin === "gerado" &&
      (data.category !== "contrato_aluguel" ||
        !new RegExp(`^${data.contractId}/gen-[0-9a-f]{64}-[^/]+\\.docx$`).test(data.filePath))
    ) {
      throw new Error("Identificação da versão do Word inválida.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return requireResult(
      await supabaseAdmin.rpc(
        "rental_register_workflow_file" as never,
        {
          p_actor: context.userId,
          p_id: data.contractId,
          p_revision: data.revision,
          p_draft: data.draft,
          p_file: data,
        } as never,
      ),
    ) as unknown as { id: string };
  });

export const listRentalWorkspaceFiles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ contractId: z.uuid() }))
  .handler(async ({ data, context }) => {
    const rows = requireResult(
      await context.supabase
        .from("rental_workspace_files" as never)
        .select(
          "id,file_path,file_name,mime_type,size_bytes,category,origin,created_at,draft_revision",
        )
        .eq("draft_id", data.contractId)
        .order("created_at", { ascending: false }),
    ) as unknown as (DocRow & { draft_revision: number })[];
    return Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        contractId: data.contractId,
        filePath: row.file_path,
        fileName: row.file_name,
        mimeType: row.mime_type,
        sizeBytes: row.size_bytes,
        category: normalizeRentalCategory(row.category),
        origin: row.origin ?? "externo",
        createdAt: row.created_at,
        sourceRevision: String(row.draft_revision),
        reviewedAt: null,
        reviewCurrent: false,
        signedAt: null,
        url: await signDoc(context.supabase, row.file_path),
      })),
    );
  });

function materializeWorkspace(input: RentalWorkspaceInput) {
  const missing = workspaceBaseIssues(input)[0];
  if (missing) throw new Error(missing.label);
  const primary = input.guarantees[0];
  return {
    property: { ...propertyPayload(input.property.data), id: input.property.existingId },
    tenants: input.tenants.map((t) => ({ ...tenantPayload(t.data), id: t.existingId })),
    guarantees: input.guarantees.map((g) => ({
      tipo: g.tipo,
      // Sem fiador a chave é omitida (nunca `null`): a conferência no banco não lê pessoa.
      ...guaranteePerson(
        g.guarantor ? { ...guarantorPayload(g.guarantor.data), id: g.guarantor.existingId } : undefined,
      ),
      valor_caucao: g.tipo === "caucao" ? (g.valorCaucao ?? null) : null,
      seguro_seguradora: orNull(g.seguroSeguradora),
      seguro_apolice: orNull(g.seguroApolice),
      seguro_valor_mensal: g.seguroValorMensal ?? null,
      conjuge: g.tipo === "fiador" ? sanitizeSpouse(g.conjuge) : null,
    })),
    contract: {
      valor_mensal: input.valorMensal,
      comissao_mensal: input.comissaoMensal ?? null,
      valor_caucao: primary?.valorCaucao ?? null,
      garantia_tipo: primary?.tipo ?? "sem_garantia",
      seguro_seguradora: orNull(primary?.seguroSeguradora),
      seguro_apolice: orNull(primary?.seguroApolice),
      seguro_valor_mensal: primary?.seguroValorMensal ?? null,
      data_inicio: input.dataInicio,
      data_fim: input.dataFim,
      dia_vencimento: input.diaVencimento,
      status: input.status,
      payment_status: "pendente",
      proximo_vencimento: nextDueDate(input.dataInicio, input.diaVencimento),
      observacoes: orNull(input.observacoes),
      template_options: input.template,
    },
  };
}

/** Salva a pasta de entrada sem gerar, registrar ou conferir um documento de locação. */
export const saveRentalForInspection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.uuid(), revision: z.number().int().positive() }))
  .handler(async ({ data, context }) => {
    const draft = await loadWorkspaceDraft(context.supabase, data.id);
    if (!draft) {
      // A resposta da primeira tentativa pode ter se perdido depois do commit.
      await assertRentalWorkflowAccess(context.supabase, data.id);
      return { contractId: data.id };
    }
    if (draft.revision !== data.revision)
      throw new Error("O rascunho mudou em outra tela. Reabra a pasta e confira os dados.");
    if (draft.input.brand === "ambas" && !draft.input.template.modelBrand)
      throw new Error("Selecione a imobiliária do contrato antes de iniciar a vistoria.");
    const payload = materializeWorkspace(draft.input);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = requireResult(
      await supabaseAdmin.rpc(
        "rental_confirm_workflow_file" as never,
        {
          p_actor: context.userId,
          p_id: data.id,
          p_revision: String(data.revision),
          p_document: null,
          p_reviewed: false,
          p_materialize: { ...payload, purpose: "inspection" },
        } as never,
      ),
    ) as unknown as { contractId: string; reviewedAt: null };
    if (result?.contractId !== data.id || result.reviewedAt !== null)
      throw new Error("Não foi possível confirmar a pasta da locação.");
    return { contractId: result.contractId };
  });

async function confirmWorkflowFile(
  actor: string,
  id: string,
  documentId: string,
  revision: string | null,
  reviewed: boolean,
  payload?: ReturnType<typeof materializeWorkspace>,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const result = requireResult(
    await supabaseAdmin.rpc(
      "rental_confirm_workflow_file" as never,
      {
        p_actor: actor,
        p_id: id,
        p_document: documentId,
        p_revision: revision,
        p_reviewed: reviewed,
        p_materialize: payload ?? null,
      } as never,
    ),
  ) as unknown as { id: string; contractId: string; reviewedAt: string | null };
  if (
    result?.id !== documentId ||
    result.contractId !== id ||
    Boolean(result.reviewedAt) !== reviewed
  ) {
    throw new Error("O servidor não confirmou a conferência deste documento.");
  }
  return result;
}

export const confirmRentalWorkflowFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.uuid(),
      documentId: z.uuid(),
      draft: z.boolean(),
      revision: z.string().max(90),
    }),
  )
  .handler(async ({ data, context }) => {
    const draft = data.draft ? await loadWorkspaceDraft(context.supabase, data.id) : null;
    return confirmWorkflowFile(
      context.userId,
      data.id,
      data.documentId,
      data.revision,
      true,
      draft ? materializeWorkspace(draft.input) : undefined,
    );
  });
