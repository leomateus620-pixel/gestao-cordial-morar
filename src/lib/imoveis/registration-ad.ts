import { z } from "zod";
import { plainText } from "@/lib/cordial-site/presentation";
import { stripInternalSiteNotes } from "@/lib/imobibrasil/serializers";
import type { PropertyWriteInput } from "@/types/property";
import { normalizeDestinations, type OwnedDestination } from "./destinations";
import { AREA_UNITS, formatArea, normalizeAreaUnit } from "./area-unit";

export const PROPERTY_TYPES = [
  "Casa",
  "Apartamento",
  "Kitnet",
  "Sobrado",
  "Terreno",
  "Sala Comercial",
  "Comercial",
  "Galpão",
  "Chácara",
  "Sítio / Chácara",
  "Área",
  "Área Rural",
  "Prédio",
] as const;

export const adAmenities = {
  integrada: "Sala de estar e jantar integradas",
  cozinha: "Cozinha planejada",
  gourmet: "Espaço gourmet",
  churrasqueira: "Churrasqueira",
  lavanderia: "Lavanderia",
  climatizado: "Climatizado",
  monitorado: "Condomínio monitorado",
  portao: "Portão eletrônico",
  piscina: "Piscina",
  festas: "Salão de festas",
  elevador: "Elevador",
} as const;

const amenityKeys = Object.keys(adAmenities) as Array<keyof typeof adAmenities>;
export const adExtrasSchema = z.object({
  amenities: z.array(z.enum(amenityKeys)).max(amenityKeys.length),
  remaining: z.string().max(1500),
});
export type AdExtras = z.infer<typeof adExtrasSchema>;
export const emptyAdExtras: AdExtras = { amenities: [], remaining: "" };

export const adTextSchema = z.object({
  body: z.string().max(12_000),
  source: z.enum(["standard", "sol", "manual"]),
  extras: adExtrasSchema,
});
export type AdText = z.infer<typeof adTextSchema>;

export const adApprovalInput = z.object({
  draftVersion: z.number().int().nonnegative(),
  propertyRevision: z.number().int().positive(),
  previewKey: z.string().regex(/^[a-f0-9]{64}$/),
  text: adTextSchema,
});
export type AdApprovalInput = z.infer<typeof adApprovalInput>;

const shortText = z.string().max(240).nullable().optional();
const count = z.number().int().min(0).max(999).nullable().optional();
const amount = z.number().nonnegative().max(1e12).nullable().optional();
const flag = z.boolean().nullable().optional();
/** Unidade de exibição; as áreas chegam sempre em m². */
const areaUnit = z.enum(AREA_UNITS).nullable().optional();

export const adFactsInputSchema = z.object({
  operacao: z.enum(["venda", "aluguel"]),
  finalidade: shortText,
  tipo: shortText,
  bairro: shortText,
  cidade: shortText,
  uf: shortText,
  dormitorios: count,
  suites: count,
  banheiros: count,
  vagas: count,
  salas: count,
  areaPrincipal: amount,
  areaTipo: shortText,
  areaTotal: amount,
  areaUtil: amount,
  areaConstruida: amount,
  areaTerreno: amount,
  areaPrincipalUnidade: areaUnit,
  areaTotalUnidade: areaUnit,
  areaUtilUnidade: areaUnit,
  areaConstruidaUnidade: areaUnit,
  areaTerrenoUnidade: areaUnit,
  mobiliado: flag,
  aceitaFinanciamento: flag,
  permuta: flag,
  valor: amount,
  valorModo: z.enum(["fixo", "consulte"]).optional(),
  pontosFortes: z.string().max(12_000).nullable().optional(),
});
type AdFactsInput = z.infer<typeof adFactsInputSchema>;

/** O endpoint de geração recebe este recorte, sem endereço, documentos ou notas. */
export function adFactsInput(
  v: Partial<PropertyWriteInput> & Pick<PropertyWriteInput, "operacao">,
): AdFactsInput {
  return {
    operacao: v.operacao,
    finalidade: v.finalidade,
    tipo: v.tipo,
    bairro: v.bairro,
    cidade: v.cidade,
    uf: v.uf,
    dormitorios: v.dormitorios,
    suites: v.suites,
    banheiros: v.banheiros,
    vagas: v.vagas,
    salas: v.salas,
    areaPrincipal: v.areaPrincipal,
    areaTipo: v.areaTipo,
    areaTotal: v.areaTotal,
    areaUtil: v.areaUtil,
    areaConstruida: v.areaConstruida,
    areaTerreno: v.areaTerreno,
    areaPrincipalUnidade: v.areaPrincipalUnidade,
    areaTotalUnidade: v.areaTotalUnidade,
    areaUtilUnidade: v.areaUtilUnidade,
    areaConstruidaUnidade: v.areaConstruidaUnidade,
    areaTerrenoUnidade: v.areaTerrenoUnidade,
    mobiliado: v.mobiliado,
    aceitaFinanciamento: v.aceitaFinanciamento,
    permuta: v.permuta,
    valor: v.valor,
    valorModo: v.valorModo,
    pontosFortes: v.pontosFortes,
  };
}

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const line = (value: string | null | undefined) => plainText(value).replace(/\s+/gu, " ").trim();
const para = (value: string | null | undefined) => plainText(value).replace(/\r\n?/g, "\n").trim();
const area = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
const quantity = (n: unknown) =>
  typeof n === "number" && Number.isInteger(n) && n >= 0 ? n : null;
const folded = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Só "ha" entra nos fatos: áreas em m² mantêm o formato dos anúncios já revisados. */
const haOnly = (unit: unknown) => (normalizeAreaUnit(unit) === "ha" ? ("ha" as const) : undefined);

function areasOf(v: AdFactsInput) {
  const recordedType = line(v.areaTipo);
  const name = folded(recordedType).replace(/^area\s+/, "");
  const knownTypes = {
    util: "Área útil",
    total: "Área total",
    construida: "Área construída",
    terreno: "Área do terreno",
    "do terreno": "Área do terreno",
    privativa: "Área privativa",
  };
  const typed =
    knownTypes[name as keyof typeof knownTypes] ??
    (recordedType ? `Área principal (${recordedType})` : "Área principal");
  const measures = [
    { id: "principal", label: typed, value: area(v.areaPrincipal), unit: haOnly(v.areaPrincipalUnidade) },
    { id: "total", label: "Área total", value: area(v.areaTotal), unit: haOnly(v.areaTotalUnidade) },
    { id: "util", label: "Área útil", value: area(v.areaUtil), unit: haOnly(v.areaUtilUnidade) },
    {
      id: "construida",
      label: "Área construída",
      value: area(v.areaConstruida),
      unit: haOnly(v.areaConstruidaUnidade),
    },
    { id: "terreno", label: "Área do terreno", value: area(v.areaTerreno), unit: haOnly(v.areaTerrenoUnidade) },
  ];
  return measures.filter(
    (m, i) =>
      m.value !== null &&
      !measures.slice(0, i).some((a) => a.label === m.label && a.value === m.value && a.unit === m.unit),
  );
}

export function publicAdFacts(v: AdFactsInput, extras: AdExtras) {
  const modo = v.valorModo ?? (v.valor == null ? "consulte" : "fixo");
  return {
    operacao: v.operacao,
    finalidade: line(v.finalidade),
    tipo: line(v.tipo),
    local: { bairro: line(v.bairro), cidade: line(v.cidade), uf: line(v.uf) },
    counts: {
      dormitorios: quantity(v.dormitorios),
      suites: quantity(v.suites),
      banheiros: quantity(v.banheiros),
      vagas: quantity(v.vagas),
      salas: quantity(v.salas),
    },
    areas: areasOf(v),
    price: { mode: modo, value: modo === "consulte" ? null : area(v.valor) },
    mobiliado: v.mobiliado === true,
    financiavel: v.operacao === "venda" && v.aceitaFinanciamento === true,
    permuta: v.operacao === "venda" && v.permuta === true,
    amenities: amenityKeys.filter((k) => extras.amenities.includes(k)),
    highlights: para(stripInternalSiteNotes(v.pontosFortes)),
    remaining: para(stripInternalSiteNotes(extras.remaining)),
  };
}
export type PublicAdFacts = ReturnType<typeof publicAdFacts>;

export const openings = ["direta", "convite", "caracteristicas"] as const;
export const adSuggestionSchema = z
  .object({
    opening: z.enum(openings),
    highlights: z.array(z.string()).max(3),
  })
  .strict();
export type AdSuggestion = z.infer<typeof adSuggestionSchema>;

function featuresOf(f: PublicAdFacts) {
  const { dormitorios, suites, banheiros, vagas, salas } = f.counts;
  const features: Array<{ id: string; text: string }> = [];
  const add = (id: string, text: string) => features.push({ id, text });
  if (dormitorios)
    add(
      "dormitorios",
      `${dormitorios} ${dormitorios === 1 ? "dormitório" : "dormitórios"}${suites && suites <= dormitorios ? ` (${suites === 1 ? "1 suíte" : `${suites} suítes`})` : ""}`,
    );
  if (suites && (!dormitorios || suites > dormitorios))
    add("suites", suites === 1 ? "1 suíte" : `${suites} suítes`);
  if (banheiros) add("banheiros", `${banheiros} ${banheiros === 1 ? "banheiro" : "banheiros"}`);
  if (vagas) add("vagas", `${vagas} ${vagas === 1 ? "vaga" : "vagas"} de garagem`);
  if (salas) add("salas", `${salas} ${salas === 1 ? "sala" : "salas"}`);
  for (const m of f.areas) add(`area_${m.id}`, `${m.label}: ${formatArea(m.value, m.unit)}`);
  return features;
}

/** Ao gateway vão só enums, números e indicadores. Textos digitados ficam no Gestão. */
export function adModelFacts(f: PublicAdFacts) {
  const features = featuresOf(f);
  return {
    finalidade: f.operacao,
    tipo: PROPERTY_TYPES.find((t) => folded(t) === folded(f.tipo)) ?? "Imóvel",
    localizacao: { possuiBairro: !!f.local.bairro, possuiCidade: !!f.local.cidade },
    caracteristicas: f.counts,
    metragem: f.areas.map(({ id, label, value }) => ({
      id,
      tipo: [
        "Área útil",
        "Área total",
        "Área construída",
        "Área do terreno",
        "Área privativa",
      ].includes(label)
        ? label
        : "Área principal",
      value,
    })),
    preco: f.price,
    comodidades: f.amenities,
    diferenciais: {
      mobiliado: f.mobiliado,
      financiavel: f.financiavel,
      permuta: f.permuta,
      adicionais: !!f.highlights,
    },
    temItensQuePermanecem: !!f.remaining,
    destaquesPermitidos: features.map(({ id }) => id),
  };
}

export function adReady(f: PublicAdFacts) {
  return !!(
    f.tipo &&
    f.local.cidade &&
    f.local.bairro &&
    (f.price.mode === "consulte" || f.price.value)
  );
}

export function adBody(f: PublicAdFacts, suggestion?: AdSuggestion) {
  const title = `${f.tipo || "Imóvel"} ${f.operacao === "aluguel" ? "para alugar" : "à venda"}${f.local.bairro ? ` no bairro ${f.local.bairro}` : ""}`;
  const local = [f.local.bairro, [f.local.cidade, f.local.uf].filter(Boolean).join(" / ")]
    .filter(Boolean)
    .join(" · ");
  const characteristics = featuresOf(f);
  const featured = (suggestion?.highlights ?? []).flatMap((id) =>
    characteristics.filter((c) => c.id === id),
  );
  const ordered = [...featured, ...characteristics.filter((c) => !featured.includes(c))];
  const intro =
    suggestion?.opening === "convite"
      ? "Confira os detalhes e agende um horário para conhecer o imóvel."
      : suggestion?.opening === "caracteristicas" && featured.length
        ? `Conheça o imóvel. Entre as características cadastradas, confira ${featured[0]!.text.toLocaleLowerCase("pt-BR")}.`
        : "Conheça este imóvel e confira os detalhes para planejar sua visita.";
  const block = (heading: string, rows: string[]) =>
    rows.length ? [heading, ...rows.map((r) => `• ${r}`)].join("\n") : "";
  const differences = [
    ...f.amenities.map((k) => adAmenities[k]),
    ...(f.mobiliado ? ["Mobiliado"] : []),
    ...(f.financiavel ? ["Financiável"] : []),
    ...(f.permuta ? ["Aceita permuta"] : []),
    ...f.highlights.split("\n").filter(Boolean),
  ];
  return [
    title,
    intro,
    local,
    block(
      "Características do imóvel",
      ordered.map(({ text }) => text),
    ),
    block("Diferenciais", differences),
    block("Permanecem no imóvel", f.remaining.split("\n").filter(Boolean)),
  ]
    .filter(Boolean)
    .join("\n\n");
}

// O convite neutro fica no campo canônico. A projeção de cada canal o personaliza.
export const AD_VISIT = "Agende uma visita com a nossa equipe.";
export const AD_NOTICE =
  "Informações, valores e disponibilidade podem mudar. Confirme os dados e a disponibilidade com a imobiliária.";

export function canonicalAd(body: string, facts: PublicAdFacts) {
  const { mode, value } = facts.price;
  const price =
    mode === "consulte"
      ? "Valor sob consulta"
      : value !== null
        ? `${money.format(value)}${facts.operacao === "aluguel" ? " / mês" : ""}`
        : "";
  return [para(body), AD_VISIT, price, AD_NOTICE].filter(Boolean).join("\n\n");
}

export function adReviewFacts(
  f: PublicAdFacts,
  values: Partial<PropertyWriteInput>,
  targets: readonly string[],
) {
  // A rua só entra aqui para vincular a política de ocultação e a versão revista. Nunca vai ao gateway.
  return {
    "Tipo e finalidade": [f.tipo, f.operacao, f.finalidade],
    "Localização e exibição do endereço": [
      f.local,
      values.exibirEnderecoSite ?? "nao",
      line(values.logradouro),
      line(values.numero),
      line(values.complemento),
    ],
    "Dormitórios, suítes, banheiros, vagas e salas": f.counts,
    Metragem: f.areas,
    "Valor e modalidade": f.price,
    "Comodidades e diferenciais": [
      f.mobiliado,
      f.financiavel,
      f.permuta,
      f.amenities,
      f.highlights,
    ],
    "Itens que permanecem": f.remaining,
    Destinos: normalizeDestinations(targets),
  };
}

export type AdReviewFacts = ReturnType<typeof adReviewFacts>;
export function adChanges(before: AdReviewFacts | undefined, after: AdReviewFacts) {
  return before
    ? (Object.keys(after) as Array<keyof AdReviewFacts>).filter(
        (k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]),
      )
    : [];
}

export function adWarnings(f: PublicAdFacts) {
  const warnings: Array<{ message: string; step: number; required?: boolean }> = [];
  if (!f.tipo) warnings.push({ message: "Tipo de imóvel não informado", step: 0, required: true });
  if (!f.local.bairro) warnings.push({ message: "Bairro não informado", step: 1 });
  if (!f.local.cidade) warnings.push({ message: "Cidade não informada", step: 1 });
  if (
    /^(casa|apartamento|kitnet|sobrado|chácara|sítio)/i.test(f.tipo) &&
    f.counts.dormitorios === null
  ) {
    warnings.push({ message: "Dormitórios não informado", step: 2 });
  }
  if (!f.areas.length) warnings.push({ message: "Metragem não informada", step: 2 });
  if (f.price.mode !== "consulte" && f.price.value === null)
    warnings.push({ message: "Valor não informado", step: 3 });
  return warnings;
}

export type AdChannelPreview = {
  brand: OwnedDestination;
  description: string;
  imobi: {
    description: string;
    highlights: string;
    bytes: number;
    highlightsBytes: number;
    fits: boolean;
  } | null;
};

export type AdDraftInput = {
  values: Partial<PropertyWriteInput>;
  targets: OwnedDestination[];
  text: AdText;
  basedOn?: AdReviewFacts;
};
export type AdSendStatus = {
  brand: OwnedDestination;
  accepted: boolean;
  message?: string;
  siteState?: string;
};
export type AdApprovalReceipt = {
  id: string;
  key: string;
  at: string;
  by: string;
  facts: AdReviewFacts;
  integration: "own" | "imobi";
  targets: OwnedDestination[];
  text: string;
  sends: AdSendStatus[];
  pendingWithdrawals?: OwnedDestination[];
};
export type AdDraftState = {
  version: number;
  propertyRevision: number;
  draft: AdDraftInput | null;
  approval: AdApprovalReceipt | null;
  completed: boolean;
};
