import { createServerFn } from "@tanstack/react-start";
import { parseMobiliado, serializeMobiliado } from "./mobiliado";
import { normalizeAreaUnit, parseAreaUnit, pickMainArea, type AreaUnit } from "./area-unit";
import { validateAddressNumber } from "@/lib/imoveis/address-rules";
import { codeColumnsFor, normalizePropertyCode, otherBrandFor } from "./code-search";
import {
  propertySituacao,
  situacaoFilterRank,
  situacaoFromRank,
  type CatalogSituacao,
} from "./situacao";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { watermarkLabel, type WatermarkVariant } from "@/lib/imoveis/watermark-config";
import type {
  Property,
  PropertyDetail,
  PropertyImage,
  PropertyPublicationBadge,
  PropertyWriteInput,
} from "@/types/property";

const WRITE_COLUMNS: Record<keyof PropertyWriteInput, string> = {
  carteira: "carteira",
  operacao: "operacao",
  finalidade: "finalidade",
  tipo: "tipo",
  codigo: "codigo",
  codigoCordial: "codigo_cordial",
  codigoMorar: "codigo_morar",
  referencia: "referencia",
  localizacaoExibida: "localizacao_exibida",
  cep: "cep",
  logradouro: "logradouro",
  numero: "numero",
  complemento: "complemento",
  exibirEnderecoSite: "exibir_endereco_site",
  bairro: "bairro",
  cidade: "cidade",
  uf: "uf",
  zona: "zona",
  regiao: "regiao",
  dormitorios: "dormitorios",
  suites: "suites",
  banheiros: "banheiros",
  vagas: "vagas",
  salas: "salas",
  areaPrincipal: "area_principal",
  areaTipo: "area_tipo",
  areaTotal: "area_total",
  areaUtil: "area_util",
  areaConstruida: "area_construida",
  areaTerreno: "area_terreno",
  areaPrincipalUnidade: "area_principal_unidade",
  areaTotalUnidade: "area_total_unidade",
  areaUtilUnidade: "area_util_unidade",
  areaConstruidaUnidade: "area_construida_unidade",
  areaTerrenoUnidade: "area_terreno_unidade",
  mobiliado: "mobiliado",
  valor: "valor",
  valorModo: "valor_modo",
  valorIptu: "valor_iptu",
  valorCondominio: "valor_condominio",
  aceitaFinanciamento: "aceita_financiamento",
  permuta: "permuta",
  descricaoImovel: "descricao_imovel",
  pontosFortes: "pontos_fortes",
  exclusividade: "exclusividade",
  autorizacao: "autorizacao",
  escriturada: "escriturada",
  averbada: "averbada",
  comPlaca: "com_placa",
  disponibilidade: "disponibilidade",
  exibirImovel: "exibir_imovel",
  destaqueInicial: "destaque_inicial",
  proprietarioNome: "proprietario_nome",
  proprietarioTelefone: "proprietario_telefone",
  proprietarioEmail: "proprietario_email",
  observacaoImovel: "observacao_imovel",
  outrasInformacoes: "outras_informacoes",
  localizacaoMapsUrl: "localizacao_maps_url",
  corretorId: "corretor_id",
  corretorNome: "corretor_nome",
  origemCaptacao: "origem_captacao",
  nomeEmpreendimento: "nome_empreendimento",
  unidade: "unidade",
};

/** Referência técnica interna (`GC-…`) nunca pode virar código de imobiliária. */
const SYNTHETIC_CODE = /^GC-/i;

function toDbPayload(input: Partial<PropertyWriteInput>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const [key, column] of Object.entries(WRITE_COLUMNS)) {
    const value = (input as Record<string, unknown>)[key];
    if (value === undefined) continue;
    let next: unknown = value === "" ? null : value;
    if (
      (column === "codigo_cordial" || column === "codigo_morar") &&
      typeof next === "string" &&
      SYNTHETIC_CODE.test(next.trim())
    ) {
      next = null;
    }
    if (column === "mobiliado") next = serializeMobiliado(next);
    if (column.endsWith("_unidade")) next = parseAreaUnit(next);
    payload[column] = next;
  }
  applyAreaRules(payload);
  return payload;
}

const AREA_COLUMNS = ["area_principal", "area_total", "area_util", "area_construida", "area_terreno"] as const;

/**
 * Áreas ficam em m² e a unidade só acompanha um valor. Com a área principal
 * vazia, ela recebe a primeira área informada (útil, total, construída,
 * terreno) com a mesma unidade, para o catálogo filtrar e ordenar.
 */
function applyAreaRules(payload: Record<string, unknown>) {
  for (const column of AREA_COLUMNS) {
    const unit = `${column}_unidade`;
    if (!(column in payload) || !(unit in payload)) continue;
    const value = payload[column];
    if (value === null) payload[unit] = null;
    else if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      throw new Error("Informe a área como um número válido.");
    }
  }
  if (payload["area_principal"] !== null || !("area_principal" in payload)) return;
  const num = (column: string) => (typeof payload[column] === "number" ? (payload[column] as number) : null);
  const main = pickMainArea({
    util: num("area_util"),
    total: num("area_total"),
    construida: num("area_construida"),
    terreno: num("area_terreno"),
    utilUnit: payload["area_util_unidade"],
    totalUnit: payload["area_total_unidade"],
    construidaUnit: payload["area_construida_unidade"],
    terrenoUnit: payload["area_terreno_unidade"],
  });
  if (!main) return;
  payload["area_principal"] = main.value;
  if ("area_principal_unidade" in payload) payload["area_principal_unidade"] = main.unit;
  if ("area_tipo" in payload && !payload["area_tipo"]) payload["area_tipo"] = main.tipo;
}

const storedUnit = (value: unknown): AreaUnit | null =>
  value === null || value === undefined || value === "" ? null : normalizeAreaUnit(value);

/** Recusa código Cordial/Morar já usado por outro imóvel ou reservado para outro. */
async function assertCodesFree(propertyId: string | null, payload: Record<string, unknown>) {
  const { manualCodeConflict, normalizeCode } = await import("./integrity-rules");
  const pairs: Array<["cordial" | "morar", string]> = [];
  for (const [provider, column] of [["cordial", "codigo_cordial"], ["morar", "codigo_morar"]] as const) {
    const v = payload[column];
    if (typeof v === "string" && normalizeCode(v)) pairs.push([provider, v.trim()]);
  }
  if (!pairs.length) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  for (const [provider, code] of pairs) {
    const column = provider === "cordial" ? "codigo_cordial" : "codigo_morar";
    const [{ data: props }, { data: res }] = await Promise.all([
      supabaseAdmin.from("properties").select("id").ilike(column, code),
      supabaseAdmin
        .from("provider_code_reservations")
        .select("status, property_id")
        .eq("provider", provider)
        .eq("code", code),
    ]);
    const other = manualCodeConflict({
      code,
      propertyId,
      otherPropertyIds: ((props ?? []) as Array<{ id: string }>).map((p) => p.id),
      reservations: (res ?? []) as Array<{ status: string; property_id: string | null }>,
    });
    if (other) {
      throw new Error(
        `O código ${provider === "cordial" ? "Cordial" : "Morar"} ${code} já é usado pelo imóvel ${other.slice(0, 8)}.`,
      );
    }
  }
}




/** Recusa número acima do limite dos sites, sem truncar. */
export function assertAddressNumber(numero: string | null | undefined): void {
  const check = validateAddressNumber(numero);
  if (!check.ok) throw new Error(check.message);
}

type Row = Record<string, unknown>;

function mapRow(
  row: Row,
  extras: { coverUrl?: string | null; publications?: PropertyPublicationBadge[] } = {},
): Property {
  const r = row as Record<string, any>;
  return {
    id: r.id,
    carteira: r.carteira,
    operacao: r.operacao,
    tipo: r.tipo ?? null,
    localizacaoExibida: r.localizacao_exibida ?? null,
    bairro: r.bairro ?? null,
    cidade: r.cidade ?? null,
    uf: r.uf ?? null,
    valor: r.valor === null || r.valor === undefined ? null : Number(r.valor),
    valorModo: r.valor_modo,
    valorExibido: r.valor_exibido ?? null,
    dormitorios: r.dormitorios ?? null,
    suites: r.suites ?? null,
    banheiros: r.banheiros ?? null,
    vagas: r.vagas ?? null,
    areaPrincipal: r.area_principal === null || r.area_principal === undefined ? null : Number(r.area_principal),
    areaTipo: r.area_tipo ?? null,
    areaTotal: r.area_total === null || r.area_total === undefined ? null : Number(r.area_total),
    areaUtil: r.area_util === null || r.area_util === undefined ? null : Number(r.area_util),
    areaConstruida:
      r.area_construida === null || r.area_construida === undefined ? null : Number(r.area_construida),
    areaTerreno: r.area_terreno === null || r.area_terreno === undefined ? null : Number(r.area_terreno),
    areaPrincipalUnidade: storedUnit(r.area_principal_unidade),
    areaTotalUnidade: storedUnit(r.area_total_unidade),
    areaUtilUnidade: storedUnit(r.area_util_unidade),
    areaConstruidaUnidade: storedUnit(r.area_construida_unidade),
    areaTerrenoUnidade: storedUnit(r.area_terreno_unidade),
    codigo: r.codigo ?? null,
    codigoCordial: r.codigo_cordial ?? null,
    codigoMorar: r.codigo_morar ?? null,
    source: r.source,
    sourcePropertyId: r.source_property_id,
    sourceCatalogPage: r.source_catalog_page ?? null,
    sourcePropertyUrl: r.source_property_url ?? null,
    sourceCatalogUrl: r.source_catalog_url ?? null,
    sourceImportBatch: r.source_import_batch ?? null,
    createdAt: r.created_at,
    coverUrl: extras.coverUrl ?? null,
    publications: extras.publications ?? [],
    removalState: r.removal_state ?? null,
    archivedAt: r.archived_at ?? null,
    isDraft: r.is_draft ?? false,
    exibirImovel: r.exibir_imovel ?? null,
    disponibilidade: r.disponibilidade ?? null,
    situacao:
      situacaoFromRank(r.situacao_rank) ??
      propertySituacao({
        archivedAt: r.archived_at,
        isDraft: r.is_draft,
        exibirImovel: r.exibir_imovel,
        disponibilidade: r.disponibilidade,
      }),
  };
}

/**
 * Estado por marca lido só dos sites próprios (Cordial e Morar); o histórico
 * da ImobiBrasil não participa. Os ids já vêm filtrados pela RLS do usuário.
 */
async function loadOwnedChannelLinks(ids: string[]) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { sitePublicHost } = await import("@/lib/cordial-site/domains");
  const [c, m] = await Promise.all([
    supabaseAdmin.from("cordial_site_publications").select("property_id, state, public_id, public_reference").in("property_id", ids),
    supabaseAdmin.from("morar_site_publications").select("property_id, state, public_id, public_reference").in("property_id", ids),
  ]);
  if (c.error) throw new Error(c.error.message);
  if (m.error) throw new Error(m.error.message);
  const out: Array<PropertyPublicationBadge & { propertyId: string }> = [];
  for (const [brand, rows] of [["cordial", c.data], ["morar", m.data]] as const) {
    for (const r of (rows ?? []) as Array<{ property_id: string; state: string; public_id: string; public_reference: string | null }>) {
      out.push({
        propertyId: r.property_id,
        provider: brand,
        status: r.state,
        externalPropertyId: r.public_reference,
        publicUrl: r.state === "published" ? `https://${sitePublicHost(brand)}/imovel/${r.public_id}` : null,
      } as PropertyPublicationBadge & { propertyId: string });
    }
  }
  return { data: out };
}

/**
 * Capa e selos de publicação de um lote de imóveis.
 * As imagens ficam em bucket privado: a URL é assinada a cada listagem.
 */
async function loadListingExtras(
  supabase: {
    from: (table: string) => any;
    storage: { from: (bucket: string) => { createSignedUrls: (paths: string[], expires: number) => Promise<{ data: Array<{ path?: string | null; signedUrl: string }> | null }> } };
  },
  ids: string[],
) {
  const covers = new Map<string, string>();
  const publications = new Map<string, PropertyPublicationBadge[]>();
  if (!ids.length) return { covers, publications };

  const [{ data: images }, { data: links }] = await Promise.all([
    supabase
      .from("property_images")
      .select("property_id, storage_path, is_cover, position")
      .in("property_id", ids)
      // A capa é sempre a foto da posição 0 — ordenar só por posição.
      .order("position", { ascending: true }),

    loadOwnedChannelLinks(ids),
  ]);

  const pathByProperty = new Map<string, string>();
  for (const image of (images ?? []) as Array<{ property_id: string; storage_path: string }>) {
    if (!pathByProperty.has(image.property_id)) pathByProperty.set(image.property_id, image.storage_path);
  }
  const paths = Array.from(pathByProperty.values());
  if (paths.length) {
    const { data: signed } = await supabase.storage.from("property-images").createSignedUrls(paths, 3600);
    const signedByPath = new Map((signed ?? []).map((item) => [item.path ?? "", item.signedUrl]));
    for (const [propertyId, path] of pathByProperty) {
      const url = signedByPath.get(path);
      if (url) covers.set(propertyId, url);
    }
  }

  for (const link of (links ?? []) as PropertyPublicationBadge[] & Array<{ propertyId: string }>) {
    const { propertyId, ...badge } = link as PropertyPublicationBadge & { propertyId: string };
    const list = publications.get(propertyId) ?? [];
    list.push(badge);
    publications.set(propertyId, list);
  }

  return { covers, publications };
}

function escapeLike(value: string) {
  return value.replace(/[%,()]/g, " ").trim();
}


export type ImoveisSort =
  | "recentes"
  | "codigo"
  | "preco_asc"
  | "preco_desc"
  | "area_desc";

export type ListImoveisInput = {
  carteira?: "todas" | "cordial" | "morar" | "ambas";
  operacao?: "todos" | "venda" | "aluguel";
  tipo?: string | null;
  cidade?: string | null;
  bairro?: string | null;
  search?: string | null;
  /** Código exato (só dígitos). Quando válido, pausa todos os outros filtros. */
  codigo?: string | null;
  valorMin?: number | null;
  valorMax?: number | null;
  dormitoriosMin?: number | null;
  suitesMin?: number | null;
  banheirosMin?: number | null;
  vagasMin?: number | null;
  areaMin?: number | null;
  areaMax?: number | null;
  statusPublicacao?: string | null;
  /** Legado: sem `situacao`, "ocultar" (padrão) esconde arquivados; "somente" mostra só eles. */
  arquivados?: "ocultar" | "somente";
  /**
   * Situação do catálogo. Quando enviada, substitui `arquivados` e ordena por grupo
   * (disponíveis → desativados → arquivados). Seletores externos usam "disponiveis".
   */
  situacao?: CatalogSituacao;
  sort?: ImoveisSort;
  page?: number;
  pageSize?: number;
};

export const listImoveis = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: ListImoveisInput) => data ?? {})
  .handler(async ({ data, context }): Promise<{ items: Property[]; total: number; page: number; pageSize: number; otherBrandMatch?: "cordial" | "morar" | null }> => {
    const pageSize = Math.min(100, Math.max(1, data.pageSize ?? 24));
    const codeRequested = typeof data.codigo === "string" && data.codigo.trim() !== "";
    const code = codeRequested ? normalizePropertyCode(data.codigo) : null;
    if (codeRequested && !code) return { items: [], total: 0, page: 0, pageSize };
    const page = code ? 0 : Math.max(0, data.page ?? 0);

    let otherBrandMatch: "cordial" | "morar" | null = null;
    let query = context.supabase.from("properties_catalog").select("*", { count: "exact" });

    if (code) {
      // Busca exata: ativos e arquivados, sem os demais filtros; a marca só escolhe a coluna.
      const columns = codeColumnsFor(data.carteira);
      query = columns.length === 1 ? query.eq(columns[0], code) : query.or(columns.map((c) => `${c}.eq.${code}`).join(","));
    } else {

    // O recorte usa os sites próprios, com a carteira de origem como fallback.

    // Arquivados ficam guardados no sistema, mas fora do catálogo ativo.
    if (data.situacao) {
      const rank = situacaoFilterRank(data.situacao);
      if (rank !== null) query = query.eq("situacao_rank", rank);
    } else {
      query =
        data.arquivados === "somente"
          ? query.not("archived_at", "is", null)
          : query.is("archived_at", null);
    }

    if (data.carteira === "ambas") {
      query = query.contains("providers", ["cordial", "morar"]);
    } else if (data.carteira && data.carteira !== "todas") {
      query = query.contains("providers", [data.carteira]);
    }

    if (data.operacao && data.operacao !== "todos") query = query.eq("operacao", data.operacao);
    if (data.tipo) query = query.eq("tipo", data.tipo);
    if (data.cidade) query = query.eq("cidade", data.cidade);
    if (data.bairro) query = query.eq("bairro", data.bairro);
    if (data.statusPublicacao) {
      const status = data.statusPublicacao;
      if (data.carteira === "ambas") {
        query = query.eq("cordial_publication_state", status).eq("morar_publication_state", status);
      } else if (data.carteira === "cordial") {
        query = query.eq("cordial_publication_state", status);
      } else if (data.carteira === "morar") {
        query = query.eq("morar_publication_state", status);
      } else {
        query = query.contains("publication_statuses", [status]);
      }
    }

    if (typeof data.valorMin === "number") query = query.gte("valor", data.valorMin);
    if (typeof data.valorMax === "number") query = query.lte("valor", data.valorMax);
    if (typeof data.dormitoriosMin === "number") query = query.gte("dormitorios", data.dormitoriosMin);
    if (typeof data.suitesMin === "number") query = query.gte("suites", data.suitesMin);
    if (typeof data.banheirosMin === "number") query = query.gte("banheiros", data.banheirosMin);
    if (typeof data.vagasMin === "number") query = query.gte("vagas", data.vagasMin);
    if (typeof data.areaMin === "number") query = query.gte("area_principal", data.areaMin);
    if (typeof data.areaMax === "number") query = query.lte("area_principal", data.areaMax);

    const term = data.search ? escapeLike(data.search) : "";
    if (term) {
      const like = `%${term}%`;
      query = query.or(
        [
          `codigo.ilike.${like}`,
          `codigo_cordial.ilike.${like}`,
          `codigo_morar.ilike.${like}`,
          `referencia.ilike.${like}`,
          `source_property_id.ilike.${like}`,
          `tipo.ilike.${like}`,
          `localizacao_exibida.ilike.${like}`,
          `logradouro.ilike.${like}`,
          `bairro.ilike.${like}`,
          `cidade.ilike.${like}`,
          `proprietario_nome.ilike.${like}`,
        ].join(","),
      );
    }
    }

    // Em buscas por código repetido, prefira o cadastro ativo.
    if (code) query = query.order("situacao_rank", { ascending: true });

    switch (data.sort) {
      case "codigo":
        query = query.order("codigo", { ascending: true, nullsFirst: false });
        break;
      case "preco_asc":
        query = query.order("valor", { ascending: true, nullsFirst: false });
        break;
      case "preco_desc":
        query = query.order("valor", { ascending: false, nullsFirst: false });
        break;
      case "area_desc":
        query = query.order("area_principal", { ascending: false, nullsFirst: false });
        break;
    }
    query = query
      .order("created_at", { ascending: false, nullsFirst: false })
      .order("id", { ascending: true });

    const from = page * pageSize;
    const { data: rows, count, error } = await query.range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);

    const other = code ? otherBrandFor(data.carteira) : null;
    if (other && !(count ?? 0)) {
      const { count: otherCount, error: otherError } = await context.supabase
        .from("properties_catalog")
        .select("id", { count: "exact", head: true })
        .eq(other === "cordial" ? "codigo_cordial" : "codigo_morar", code as string);
      if (otherError) throw new Error(otherError.message);
      otherBrandMatch = (otherCount ?? 0) > 0 ? other : null;
    }

    const list = (rows ?? []) as Row[];
    const { covers, publications } = await loadListingExtras(
      context.supabase as never,
      list.map((row) => String((row as Record<string, unknown>)["id"])),
    );

    return {
      items: list.map((row) => {
        const id = String((row as Record<string, unknown>)["id"]);
        return mapRow(row, {
          coverUrl: covers.get(id) ?? null,
          publications: publications.get(id) ?? [],
        });
      }),
      total: count ?? 0,
      page,
      pageSize,
      otherBrandMatch,
    };
  });


export const getImovel = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data, context }): Promise<Property | null> => {
    const { data: row, error } = await context.supabase
      .from("properties")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return null;
    const { covers, publications } = await loadListingExtras(context.supabase as never, [data.id]);
    return mapRow(row as Row, {
      coverUrl: covers.get(data.id) ?? null,
      publications: publications.get(data.id) ?? [],
    });
  });


export const getImoveisFacets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ tipos: string[]; cidades: string[]; bairros: string[] }> => {
    const { data, error } = await context.supabase.from("properties").select("tipo, cidade, bairro");
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Array<{ tipo: string | null; cidade: string | null; bairro: string | null }>;
    const uniq = (values: Array<string | null>) =>
      Array.from(new Set(values.filter((v): v is string => !!v && v.trim().length > 0))).sort((a, b) =>
        a.localeCompare(b, "pt-BR"),
      );
    return {
      tipos: uniq(rows.map((r) => r.tipo)),
      cidades: uniq(rows.map((r) => r.cidade)),
      bairros: uniq(rows.map((r) => r.bairro)),
    };
  });

function mapDetail(row: Record<string, any>, extras: {
  coverUrl: string | null;
  publications: PropertyPublicationBadge[];
  images: PropertyImage[];
}): PropertyDetail {
  const base = mapRow(row as Row, { coverUrl: extras.coverUrl, publications: extras.publications });
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    ...base,
    finalidade: row.finalidade ?? null,
    codigoCordial: row.codigo_cordial ?? null,
    codigoMorar: row.codigo_morar ?? null,
    referencia: row.referencia ?? null,
    cep: row.cep ?? null,
    logradouro: row.logradouro ?? null,
    numero: row.numero ?? null,
    complemento: row.complemento ?? null,
    zona: row.zona ?? null,
    regiao: row.regiao ?? null,
    salas: row.salas ?? null,
    mobiliado: parseMobiliado(row.mobiliado),
    valorIptu: num(row.valor_iptu),
    valorCondominio: num(row.valor_condominio),
    aceitaFinanciamento: row.aceita_financiamento ?? null,
    permuta: row.permuta ?? null,
    descricaoImovel: row.descricao_imovel ?? null,
    pontosFortes: row.pontos_fortes ?? null,
    exclusividade: row.exclusividade ?? null,
    autorizacao: row.autorizacao ?? null,
    escriturada: row.escriturada ?? null,
    averbada: row.averbada ?? null,
    comPlaca: row.com_placa ?? null,
    disponibilidade: row.disponibilidade ?? null,
    exibirImovel: row.exibir_imovel ?? null,
    destaqueInicial: row.destaque_inicial ?? null,
    proprietarioNome: row.proprietario_nome ?? null,
    proprietarioTelefone: row.proprietario_telefone ?? null,
    proprietarioEmail: row.proprietario_email ?? null,
    observacaoImovel: row.observacao_imovel ?? null,
    outrasInformacoes: row.outras_informacoes ?? null,
    exibirEnderecoSite: row.exibir_endereco_site ?? null,
    localizacaoMapsUrl: row.localizacao_maps_url ?? null,
    localizacaoMapsCoords: row.localizacao_maps_coords ?? null,
    corretorId: row.corretor_id ?? null,
    corretorNome: row.corretor_nome ?? null,
    origemCaptacao: row.origem_captacao ?? null,
    nomeEmpreendimento: row.nome_empreendimento ?? null,
    unidade: row.unidade ?? null,
    revision: Number(row.revision ?? 1),
    updatedAt: row.updated_at ?? null,
    isDraft: row.is_draft ?? false,
    images: extras.images,
  };
}

/** Ficha completa: dados canônicos + galeria assinada + publicações, sem N+1. */
export const getPropertyDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data, context }): Promise<PropertyDetail | null> => {
    const [{ data: row, error }, { data: imageRows }, { data: links }] = await Promise.all([
      context.supabase.from("properties").select("*").eq("id", data.id).maybeSingle(),
      context.supabase
        .from("property_images")
        .select(
          "id, storage_path, processed_storage_path, is_cover, position, processing_status, processing_error_message, watermark_variant",
        )
        .eq("property_id", data.id)
        .order("position", { ascending: true }),

      loadOwnedChannelLinks([data.id]),
    ]);
    if (error) throw new Error(error.message);
    if (!row) return null;

    const rows = (imageRows ?? []) as Array<{
      id: string;
      storage_path: string;
      processed_storage_path: string | null;
      is_cover: boolean;
      position: number;
      processing_status: string | null;
      processing_error_message: string | null;
      watermark_variant: string | null;
    }>;
    const images: PropertyImage[] = [];
    if (rows.length) {
      const { data: signed } = await context.supabase.storage
        .from("property-images")
        .createSignedUrls(rows.map((r) => r.processed_storage_path ?? r.storage_path), 3600);
      const byPath = new Map(
        ((signed ?? []) as Array<{ path?: string | null; signedUrl: string }>).map((s) => [
          s.path ?? "",
          s.signedUrl,
        ]),
      );
      for (const r of rows) {
        const url = byPath.get(r.processed_storage_path ?? r.storage_path);
        if (url)
          images.push({
            id: r.id,
            url,
            thumbUrl: url,
            isCover: r.is_cover,
            position: r.position,
            processingStatus: (r.processing_status ?? "ready") as PropertyImage["processingStatus"],
            watermarkLabel: r.watermark_variant
              ? watermarkLabel(r.watermark_variant as WatermarkVariant)
              : null,
            processingError: r.processing_error_message,
          });
      }
    }

    const publications = ((links ?? []) as Array<PropertyPublicationBadge & { propertyId?: string }>).map(
      ({ propertyId: _omit, ...badge }) => badge as PropertyPublicationBadge,
    );


    return mapDetail(row as Record<string, any>, {
      coverUrl: images[0]?.url ?? null,
      publications,
      images,
    });
  });

export type CreateImovelInput = Partial<PropertyWriteInput> & {
  carteira: "cordial" | "morar";
  operacao: "venda" | "aluguel";
  /** Chave da intenção de cadastro: repetir a mesma chave devolve o mesmo imóvel. */
  clientIntentKey?: string | null;
  /** Rascunho criado só para receber fotos: fica como "cadastro não concluído". */
  asDraft?: boolean;
};

type AuthedCtx = { supabase: any; userId: string };

/**
 * Criação idempotente (mesma `clientIntentKey` devolve o mesmo imóvel).
 * O servidor grava quem criou; se for corretor e não houver corretor definido,
 * ele mesmo vira o corretor do imóvel. `asDraft` marca "cadastro não concluído".
 */
export async function createImovelCore(context: AuthedCtx, data: CreateImovelInput): Promise<Property> {
    const intentKey = String(data.clientIntentKey ?? "").trim() || null;

    // Idempotência: duplo clique, retry de rede ou repetição da mesma
    // solicitação recuperam o imóvel já criado em vez de criar outro.
    if (intentKey) {
      const { data: existing } = await context.supabase
        .from("properties")
        .select("*")
        .eq("client_intent_key", intentKey)
        .maybeSingle();
      if (existing) return mapRow(existing as Row);
    }

    const { asDraft, clientIntentKey: _k, ...writeData } = data;
    assertAddressNumber(writeData.numero);
    await assertCodesFree(null, toDbPayload(writeData));
    const payload: Record<string, unknown> = {
      ...toDbPayload(writeData),
      valor_modo: data.valorModo ?? (data.valor === null || data.valor === undefined ? "consulte" : "fixo"),
      source: "gestao_cordial",
      source_property_id: crypto.randomUUID(),
      created_by: context.userId,
      is_draft: Boolean(asDraft),
      ...(intentKey ? { client_intent_key: intentKey } : {}),
    };
    if (!payload["corretor_id"]) {
      const { data: roleRows } = await context.supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", context.userId);
      const roles = ((roleRows ?? []) as Array<{ role: string }>).map((r) => r.role);
      if (roles.includes("corretor") && !roles.includes("admin") && !roles.includes("secretaria")) {
        const { data: profile } = await context.supabase
          .from("profiles")
          .select("nome")
          .eq("id", context.userId)
          .maybeSingle();
        payload["corretor_id"] = context.userId;
        payload["corretor_nome"] = (profile as { nome?: string | null } | null)?.nome?.trim() || null;
      }
    }
    if (data.localizacaoMapsUrl !== undefined) {
      const { resolveMapsCoords } = await import("./maps-link.server");
      payload["localizacao_maps_coords"] = await resolveMapsCoords(data.localizacaoMapsUrl);
    }
    const { data: row, error } = await context.supabase
      .from("properties")
      .insert(payload as never)
      .select("*")
      .single();
    if (error) {
      // Corrida entre dois envios simultâneos: a restrição de unicidade da chave
      // de intenção garante um único imóvel — devolvemos o que venceu a corrida.
      if (intentKey && /duplicate key|unique/i.test(error.message)) {
        const { data: raced } = await context.supabase
          .from("properties")
          .select("*")
          .eq("client_intent_key", intentKey)
          .maybeSingle();
        if (raced) return mapRow(raced as Row);
      }
      throw new Error(error.message);
    }
    return mapRow(row as Row);
}

export const createImovel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: CreateImovelInput) => data)
  .handler(async ({ data, context }): Promise<Property> => createImovelCore(context, data));

export type UpdateImovelInput = {
  id: string;
  expectedRevision?: number | null;
  /** Campos que o usuário realmente alterou: só eles viajam para os sites. */
  changedFields?: string[] | null;
} & Partial<PropertyWriteInput>;

/** Erro de edição concorrente: a versão do imóvel mudou antes de salvar. */
export const REVISION_CONFLICT = "REVISION_CONFLICT";

/** Same column allowlist and normalization for the wizard and the property editor. */
export async function prepareImovelUpdate(id: string, rest: Partial<PropertyWriteInput>) {
  const payload = toDbPayload(rest);
  await assertCodesFree(id, payload);
  if (rest.localizacaoMapsUrl !== undefined) {
    const { resolveMapsCoords } = await import("./maps-link.server");
    payload["localizacao_maps_coords"] = await resolveMapsCoords(rest.localizacaoMapsUrl);
  }
  if (!Object.keys(payload).length) throw new Error("Nada para salvar.");
  return payload;
}

export function registrationDraftValues(values: Partial<PropertyWriteInput>) {
  return Object.fromEntries(
    Object.keys(WRITE_COLUMNS)
      .filter((key) => !["codigo", "codigoCordial", "codigoMorar", "descricaoImovel"].includes(key))
      .map((key) => [key, values[key as keyof PropertyWriteInput]])
      .filter(([, value]) => value !== undefined),
  ) as Partial<PropertyWriteInput>;
}

/**
 * Salva a edição local, incrementa a revisão e enfileira `update` apenas para
 * provedores já vinculados — nunca cria publicação nova a partir da edição.
 *
 * Gravar, versionar e enfileirar acontecem numa única operação no banco: se a
 * gravação falha, nada é enfileirado; se a versão mudou no meio, devolve conflito.
 */
export async function updateImovelCore(
  context: AuthedCtx,
  data: UpdateImovelInput,
): Promise<{ property: PropertyDetail | null; queued: string[] }> {
    const { id, expectedRevision, changedFields, ...rest } = data;
    const payload = await prepareImovelUpdate(id, rest);

    // Autorização: a leitura passa pelas regras de acesso do usuário.
    const { data: current, error: readError } = await context.supabase
      .from("properties")
      .select("revision, numero, registration_ad, registration_completed_at")
      .eq("id", id)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!current) throw new Error("Imóvel não encontrado ou sem permissão.");
    if (current.registration_ad && !current.registration_completed_at) {
      throw new Error("Abra Continuar cadastro para editar o rascunho em revisão.");
    }
    // Registro legado: só valida o número quando ele foi alterado agora.
    if (rest.numero !== undefined && (rest.numero ?? "").trim() !== ((current as { numero?: string | null }).numero ?? "").trim()) {
      assertAddressNumber(rest.numero);
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Imóvel, revisão, destinos e campos alterados numa única transação. Os
    // campos do trabalho novo são a UNIÃO com os ainda não enviados de edições
    // anteriores — nenhum trabalho antigo tem a intenção sobrescrita.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: saved, error: saveError } = await (supabaseAdmin.rpc as any)(
      "property_save_revision_enqueue_v2",
      {
        _property_id: id,
        _expected_revision: expectedRevision ?? null,
        _payload: payload,
        // A RPC descobre os destinos sob a trava da transação. A lista lida no
        // navegador/servidor poderia ficar obsoleta antes da gravação.
        _targets: null,
        _requested_by: context.userId,
        _action: "update",
        // [] significa que nenhum campo foi tocado; NULL significa escopo
        // completo. São intenções diferentes e não podem ser coalescidas.
        _changed_fields: changedFields === undefined ? null : changedFields,
      },
    );
    if (saveError) throw new Error(saveError.message);
    const result = (saved ?? {}) as { ok?: boolean; conflict?: boolean; revision?: number; providers?: string[] };
    if (result.conflict) {
      throw new Error(
        `${REVISION_CONFLICT}: este imóvel foi alterado por outra pessoa enquanto você editava. Recarregue a página para ver a versão atual antes de salvar.`,
      );
    }
    if (!result.ok) throw new Error("Não foi possível salvar o imóvel.");

    // Marca a edição feita por pessoa (ordem "Mais recentes"). Só esta coluna:
    // não dispara envio aos sites nem mexe em fotos.
    await supabaseAdmin
      .from("properties")
      .update({ last_user_edit_at: new Date().toISOString() } as never)
      .eq("id", id);

    const { data: row, error } = await context.supabase
      .from("properties")
      .select("*")
      .eq("id", id)
      .single();
    if (error) throw new Error(error.message);

    return {
      property: mapDetail(row as Record<string, any>, {
        coverUrl: null,
        publications: [],
        images: [],
      }),
      queued: result.providers ?? [],
    };
}

export const updateImovel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: UpdateImovelInput) => data)
  .handler(async ({ data, context }) => updateImovelCore(context, data));


export type DeleteImovelResult = {
  status: "deleted" | "pending_removal";
  providers: string[];
};

/**
 * Exclui o imóvel do Gestão Cordial. Se ele estiver publicado, primeiro
 * enfileira a remoção nos sites; o cadastro só é apagado quando os provedores
 * confirmarem (ver `finalizePendingRemoval`).
 */
export const deleteImovel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data, context }): Promise<DeleteImovelResult> => {
    const { id } = data;
    const { data: current, error: readError } = await context.supabase
      .from("properties")
      .select("id, revision")
      .eq("id", id)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!current) throw new Error("Imóvel não encontrado ou sem permissão.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: requested, error } = await supabaseAdmin.rpc("property_retire_request" as never, {
      _property_id: id, _requested_by: context.userId, _action: "delete",
      _expected_revision: current.revision,
    } as never);
    if (error) throw new Error(error.message);
    const result = (requested ?? {}) as { ok?: boolean; conflict?: boolean; providers?: string[] };
    if (result.conflict) throw new Error(`${REVISION_CONFLICT}: o imóvel mudou durante a exclusão.`);
    if (!result.ok) throw new Error("Não foi possível registrar a exclusão.");
    const providers = result.providers ?? [];
    if (!providers.length) {
      const { finalizePendingRemoval } = await import("@/lib/imoveis/purge.server");
      await finalizePendingRemoval(supabaseAdmin, id);
      return { status: "deleted", providers };
    }
    return { status: "pending_removal", providers };
  });

export type ArchiveImovelResult = {
  status: "archived" | "pending_archive";
  providers: string[];
  alreadyRequested?: boolean;
};

function archiveErrorMessage(message: string): string {
  if (message.includes("sem_permissao")) {
    return "Seu perfil não pode arquivar ou reativar imóveis. Peça à secretaria ou à direção.";
  }
  if (message.includes("imovel_em_remocao")) {
    return "Este imóvel está em processo de exclusão e não pode ser arquivado agora.";
  }
  return message;
}

/**
 * Arquiva o imóvel: o anúncio sai dos sites (ação `unpublish`), mas o cadastro,
 * fotos, vídeos, códigos e histórico continuam guardados no Gestão Cordial.
 * O pedido é uma transação (`property_retire_request`); o imóvel só vira
 * "Arquivado" quando todos os destinos confirmam (`property_archive_finalize`).
 */
export const archiveImovel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data, context }): Promise<ArchiveImovelResult> => {
    const { id } = data;
    const { data: current, error: readError } = await context.supabase
      .from("properties")
      .select("id, revision, removal_state")
      .eq("id", id)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!current) throw new Error("Imóvel não encontrado ou sem permissão.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Escopo por imobiliária: o usuário precisa poder mexer em todo destino
    // que será retirado — nunca concluir parcialmente.
    // Imobi OFF: os destinos são os sites próprios onde o imóvel está no ar.
    const { data: ownLinks } = await loadOwnedChannelLinks([id]);
    const targets = ownLinks.filter((l) => l.status === "published").map((l) => l.provider as string).sort();
    const { assertProviderScope, kickWorker } = await import("@/lib/imoveis/sync-helpers.server");
    if (targets.length) {
      try {
        await assertProviderScope(context.supabase as never, context.userId, targets as never);
      } catch {
        throw new Error(
          `Este imóvel também está em ${targets.join(" e ")}, e seu acesso não cobre todos esses sites. Peça à direção para arquivar.`,
        );
      }
    }

    const { data: requested, error } = await supabaseAdmin.rpc("property_retire_request" as never, {
      _property_id: id, _requested_by: context.userId, _action: "unpublish",
      _expected_revision: current.revision,
    } as never);
    if (error) throw new Error(archiveErrorMessage(error.message));
    const result = (requested ?? {}) as {
      ok?: boolean; conflict?: boolean; providers?: string[]; alreadyRequested?: boolean; state?: string;
    };
    if (result.conflict) throw new Error(`${REVISION_CONFLICT}: o imóvel mudou durante o arquivamento. Tente de novo.`);
    if (!result.ok) throw new Error("Não foi possível registrar o arquivamento.");
    const providers = result.providers ?? [];
    const { finalizePendingArchive } = await import("@/lib/imoveis/purge.server");
    const finalized = await finalizePendingArchive(supabaseAdmin, id);
    if (finalized.status === "archived") {
      return { status: "archived", providers, alreadyRequested: result.alreadyRequested };
    }
    await kickWorker(supabaseAdmin as never);
    return { status: "pending_archive", providers, alreadyRequested: result.alreadyRequested };
  });

/** Reativa um imóvel arquivado: volta ao catálogo, sem republicar automaticamente. */
export const unarchiveImovel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data, context }): Promise<{ status: "active" }> => {
    const { data: current, error: readError } = await context.supabase
      .from("properties")
      .select("id, revision")
      .eq("id", data.id)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!current) throw new Error("Imóvel não encontrado ou sem permissão.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error } = await supabaseAdmin.rpc("property_unarchive" as never, {
      _property_id: data.id, _requested_by: context.userId, _expected_revision: current.revision,
    } as never);
    if (error) throw new Error(archiveErrorMessage(error.message));
    const r = (result ?? {}) as { ok?: boolean; conflict?: boolean };
    if (r.conflict) throw new Error(`${REVISION_CONFLICT}: o imóvel mudou durante a reativação. Tente de novo.`);
    if (!r.ok) throw new Error("Não foi possível reativar o imóvel.");
    return { status: "active" };
  });

export type ArchiveProgressView = {
  removalState: string | null;
  archivedAt: string | null;
  destinations: Array<{
    provider: string;
    state: "pendente" | "retirado" | "falhou";
    message: string | null;
  }>;
  ownSite: "fora_do_ar" | "no_ar" | "nunca_publicado";
};

/** Estado do arquivamento por destino, para a faixa da ficha. */
export const getArchiveProgress = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data, context }): Promise<ArchiveProgressView> => {
    const [{ data: property, error: pError }, { data: links, error: lError }, { data: site, error: sError }] =
      await Promise.all([
        context.supabase.from("properties").select("removal_state, archived_at").eq("id", data.id).maybeSingle(),
        loadOwnedChannelLinks([data.id]).then((r) => ({ ...r, error: null as Error | null })),
        Promise.resolve({ data: null as { state: string } | null, error: null }),
      ]);
    if (pError) throw new Error(pError.message);
    if (lError) throw new Error(lError.message);
    const cordial = (links ?? []).find((l) => l.provider === "cordial");
    void site; void sError;
    return {
      removalState: property?.removal_state ?? null,
      archivedAt: property?.archived_at ?? null,
      // Estado real de cada site próprio; nada de confirmação externa fictícia.
      destinations: property?.removal_state
        ? (links ?? []).map((l) => ({
            provider: l.provider as string,
            state: l.status === "published" ? ("pendente" as const) : ("retirado" as const),
            message: null,
          }))
        : [],
      ownSite: !cordial ? "nunca_publicado" : cordial.status === "published" ? "no_ar" : "fora_do_ar",
    };
  });
