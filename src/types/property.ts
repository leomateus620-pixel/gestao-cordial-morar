import type { PropertySituacao } from "@/lib/imoveis/situacao";
import { formatArea as formatAreaWithUnit, type AreaUnit } from "@/lib/imoveis/area-unit";

export type { AreaUnit };

export type PropertyCarteira = "cordial" | "morar";
export type PropertyOperacao = "venda" | "aluguel";
export type PropertyValorModo = "fixo" | "consulte";

export type PropertyPublicationBadge = {
  provider: PropertyCarteira;
  status: string;
  externalPropertyId: string | null;
  /** URL canônica da API ou rota pública estável baseada no identificador externo confirmado. */
  publicUrl: string | null;
};


export type Property = {
  id: string;
  /** Cadastro iniciado pelo assistente e ainda não concluído. */
  isDraft?: boolean;

  carteira: PropertyCarteira;
  operacao: PropertyOperacao;
  tipo: string | null;
  localizacaoExibida: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  valor: number | null;
  valorModo: PropertyValorModo;
  valorExibido: string | null;
  dormitorios: number | null;
  suites: number | null;
  banheiros: number | null;
  vagas: number | null;
  areaPrincipal: number | null;
  areaTipo: string | null;
  areaTotal: number | null;
  areaUtil: number | null;
  areaConstruida: number | null;
  areaTerreno: number | null;
  /** Unidade de exibição de cada área; o valor fica sempre em m². Vazio = m². */
  areaPrincipalUnidade: AreaUnit | null;
  areaTotalUnidade: AreaUnit | null;
  areaUtilUnidade: AreaUnit | null;
  areaConstruidaUnidade: AreaUnit | null;
  areaTerrenoUnidade: AreaUnit | null;
  codigo: string | null;
  /** Código externo da publicação Cordial. */
  codigoCordial: string | null;
  /** Código externo da publicação Morar. */
  codigoMorar: string | null;
  source: string;
  sourcePropertyId: string;
  sourceCatalogPage: number | null;
  sourcePropertyUrl: string | null;
  sourceCatalogUrl: string | null;
  sourceImportBatch: string | null;
  createdAt: string;
  coverUrl: string | null;
  publications: PropertyPublicationBadge[];
  removalState: string | null;
  archivedAt: string | null;
  /** Situação no catálogo (disponível, desativado ou arquivado), vinda de `situacao_rank`. */
  situacao?: PropertySituacao;
  exibirImovel?: boolean | null;
  disponibilidade?: string | null;
};

export type PropertyImageProcessingStatus =
  | "pending"
  | "processing"
  | "ready"
  | "failed_retryable"
  | "failed_permanent"
  | "failed"
  | "legacy";


export type PropertyImage = {
  id: string;
  url: string;
  /** Identidade da posição reservada antes do upload, quando houver. */
  uploadKey?: string;
  fileName?: string;
  signedAt?: number;
  assetVersion?: string | null;
  /** Versão leve usada nas listas e no organizador (carrega bem mais rápido). */
  thumbUrl: string;
  isCover: boolean;
  position: number;
  /** Estado da marca-d'água obrigatória aplicada no backend. */
  processingStatus: PropertyImageProcessingStatus;
  /** Marca aplicada (ex.: "Morar + Cordial"), quando já processada. */
  watermarkLabel: string | null;
  processingError: string | null;
};

/** Campos editáveis pelo formulário de cadastro/edição. */
export type PropertyWriteInput = {
  carteira: PropertyCarteira;
  operacao: PropertyOperacao;
  finalidade: string | null;
  tipo: string | null;
  /** Código legado/interno. Mantido apenas por compatibilidade. */
  codigo: string | null;
  /** Código externo usado exclusivamente na publicação Cordial. */
  codigoCordial: string | null;
  /** Código externo usado exclusivamente na publicação Morar. */
  codigoMorar: string | null;
  referencia: string | null;
  localizacaoExibida: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  /** Bloco, apartamento, fundos… (o Número leva só o número do prédio/casa). */
  complemento: string | null;
  /** `nao` (padrão) oculta rua/número no anúncio; `sim` exibe endereço completo. */
  exibirEnderecoSite: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  zona: string | null;
  regiao: string | null;
  dormitorios: number | null;
  suites: number | null;
  banheiros: number | null;
  vagas: number | null;
  salas: number | null;
  areaPrincipal: number | null;
  areaTipo: string | null;
  areaTotal: number | null;
  areaUtil: number | null;
  areaConstruida: number | null;
  areaTerreno: number | null;
  /** Unidade de exibição de cada área; o valor fica sempre em m². Vazio = m². */
  areaPrincipalUnidade: AreaUnit | null;
  areaTotalUnidade: AreaUnit | null;
  areaUtilUnidade: AreaUnit | null;
  areaConstruidaUnidade: AreaUnit | null;
  areaTerrenoUnidade: AreaUnit | null;
  /** `"semi"` = semi mobiliado; nos sites só `true` vira "Mobiliado". */
  mobiliado: boolean | "semi" | null;
  valor: number | null;
  valorModo: PropertyValorModo;
  valorIptu: number | null;
  valorCondominio: number | null;
  aceitaFinanciamento: boolean | null;
  permuta: boolean | null;
  descricaoImovel: string | null;
  pontosFortes: string | null;
  exclusividade: boolean | null;
  autorizacao: boolean | null;
  escriturada: boolean | null;
  averbada: boolean | null;
  comPlaca: boolean | null;
  disponibilidade: string | null;
  exibirImovel: boolean | null;
  destaqueInicial: boolean | null;
  proprietarioNome: string | null;
  proprietarioTelefone: string | null;
  proprietarioEmail: string | null;
  /** Informações internas — nunca publicadas nos sites. */
  observacaoImovel: string | null;
  /** Outras informações internas — nunca publicadas nos sites. */
  outrasInformacoes: string | null;
  /** Link do Google Maps colado pela equipe — uso interno, nunca vai aos sites. */
  localizacaoMapsUrl: string | null;
  /** Quem agenciou o imóvel. */
  corretorId: string | null;
  corretorNome: string | null;
  origemCaptacao: string | null;
  nomeEmpreendimento: string | null;
  unidade: string | null;
};

export type PropertyDetail = Property &
  PropertyWriteInput & {
    revision: number;
    updatedAt: string | null;
    /** Coordenada resolvida a partir do link do Maps, usada só para a prévia. */
    localizacaoMapsCoords: string | null;
    isDraft: boolean;
    images: PropertyImage[];
  };


export const PUBLICATION_STATUS_LABEL: Record<string, string> = {
  draft: "Rascunho",
  pending: "Pendente",
  syncing: "Sincronizando",
  published: "Publicado",
  partial: "Parcial",
  error: "Erro",
  out_of_sync: "Divergente",
  conflict: "Conflito de código",
  unpublished: "Despublicado",
};

export const NAO_INFORMADO = "Não informado no catálogo";

export function propertyLocalidade(p: Property): string | null {
  const parts = [p.bairro, [p.cidade, p.uf].filter(Boolean).join(" / ")].filter(
    (v) => v && v.trim().length > 0,
  );
  return parts.length ? parts.join(" · ") : null;
}

/** Área em m² exibida na unidade gravada ("1.400 m²" ou "2,5 ha"). */
export function formatArea(value: number | null, unit?: string | null): string | null {
  return formatAreaWithUnit(value, unit);
}
