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

/** Cômodos: entram em "Características do imóvel", na ordem do modelo. */
export const adRooms = {
  integrada: "Sala de estar e jantar integradas",
  cozinha: "Cozinha planejada",
  gourmet: "Espaço gourmet",
  churrasqueira: "Churrasqueira",
  lavanderia: "Lavanderia",
} as const;
/** Entram em "Diferenciais". */
export const adDifferentials = {
  climatizado: "Climatizado",
  monitorado: "Condomínio monitorado",
  portao: "Portão eletrônico",
  piscina: "Piscina",
  festas: "Salão de festas",
  elevador: "Elevador",
} as const;
export const adAmenities = { ...adRooms, ...adDifferentials } as const;

const roomKeys = Object.keys(adRooms) as Array<keyof typeof adRooms>;
const differentialKeys = Object.keys(adDifferentials) as Array<keyof typeof adDifferentials>;
const amenityKeys = Object.keys(adAmenities) as Array<keyof typeof adAmenities>;
export const AD_IMPACT_MAX = 160;
export const adExtrasSchema = z.object({
  amenities: z.array(z.enum(amenityKeys)).max(amenityKeys.length),
  remaining: z.string().max(1500),
  /** Sugestão do corretor para a frase de impacto. Rascunhos antigos não a têm. */
  impact: z.string().max(AD_IMPACT_MAX).default(""),
});
export type AdExtras = z.infer<typeof adExtrasSchema>;
export const emptyAdExtras: AdExtras = { amenities: [], remaining: "", impact: "" };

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
  /** Confirmação explícita para trocar uma descrição editada à mão. */
  replaceExisting: z.boolean().optional(),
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
  mobiliado: z.union([z.boolean(), z.literal("semi")]).nullable().optional(),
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
/** Texto público com quebras de linha normalizadas. */
export const normalizeAdText = (value: string | null | undefined) =>
  plainText(value).replace(/\r\n?/g, "\n").trim();
const para = normalizeAdText;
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
    semiMobiliado: v.mobiliado === "semi",
    financiavel: v.operacao === "venda" && v.aceitaFinanciamento === true,
    permuta: v.operacao === "venda" && v.permuta === true,
    amenities: amenityKeys.filter((k) => extras.amenities.includes(k)),
    highlights: para(stripInternalSiteNotes(v.pontosFortes)),
    remaining: para(stripInternalSiteNotes(extras.remaining)),
    impact: line(stripInternalSiteNotes(extras.impact)),
  };
}
export type PublicAdFacts = ReturnType<typeof publicAdFacts>;

/** A IA redige só a abertura; listas, ordem, emojis e rodapé são do sistema. */
export const adSuggestionSchema = z
  .object({ headline: z.string().max(400), paragraph: z.string().max(2400) })
  .strict();
export type AdSuggestion = z.infer<typeof adSuggestionSchema>;

const BULLET = /^\s*(?:[-–—•*·▪◦]|🔹|✔️?|✅|\d+[.)])\s*/u;
const capitalize = (s: string) => {
  const [first = "", ...rest] = Array.from(s);
  return first.toLocaleUpperCase("pt-BR") + rest.join("");
};
const cleanItem = (s: string) =>
  capitalize(
    s
      .replace(BULLET, "")
      .replace(/\s+/gu, " ")
      .trim()
      .replace(/[.;,]+$/u, ""),
  );
const itemKey = (s: string) => folded(s).replace(/[^a-z0-9]+/g, "");
const typedLines = (text: string) =>
  text
    .split(/\n|\s[•·]\s/u)
    .map((l) => l.trim())
    .filter(Boolean);

const STAY = /^(?:ficam?|ficarao?|permanecem?|permanecerao?)\b\s*(.*)$/;
const PLACE =
  /^(?:proxim|perto|a\b|ao\b|aos\b|as\b|na\b|nas\b|no\b|nos\b|em\b|de\b|localizad|situad|bem\b|junto|entre\b|numa?\b)/;
/** Linha que fala de algo que permanece no imóvel ("ficam os móveis"). */
export function isRemainingLine(value: string) {
  const text = folded(value.replace(BULLET, "")).trim();
  if (/\b(?:ficam?|permanecem?|ficarao?|permanecerao?) no imovel\b/.test(text)) return true;
  const rest = STAY.exec(text)?.[1];
  return rest !== undefined && rest !== "" && !PLACE.test(rest);
}
/** "ficam os móveis" vira "Móveis". */
export function remainingItem(value: string) {
  const text = value.replace(BULLET, "").trim();
  const lead =
    /^(?:ficam?|ficar[aã]o?|permanecem?|permanecer[aã]o?)\s+(?:no im[oó]vel\s*[:,-]?\s*)?(?:(?:os|as|o|a)\s+)?(.+)$/iu.exec(
      text,
    );
  return cleanItem(
    (lead?.[1] ?? text).replace(
      /\s+(?:ficam?|ficar[aã]o?|permanecem?|permanecer[aã]o?)\s+no im[oó]vel\.?$/iu,
      "",
    ),
  );
}
/** Separa "Pontos fortes" em diferenciais e itens que permanecem. */
export function splitHighlights(text: string) {
  const lines = typedLines(text);
  return {
    differentials: lines.filter((l) => !isRemainingLine(l)),
    remaining: lines.filter(isRemainingLine),
  };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Ordem fixa do modelo: dormitórios, suítes, banheiros, salas e cômodos, vagas, metragem. */
function characteristicsOf(f: PublicAdFacts) {
  const { dormitorios, suites, banheiros, vagas, salas } = f.counts;
  const has = (k: keyof typeof adAmenities) => f.amenities.includes(k);
  const rows: string[] = [];
  if (dormitorios) rows.push(plural(dormitorios, "dormitório", "dormitórios"));
  if (suites) rows.push(plural(suites, "suíte", "suítes"));
  if (banheiros) rows.push(plural(banheiros, "banheiro", "banheiros"));
  if (salas && !(has("integrada") && salas <= 1)) rows.push(plural(salas, "sala", "salas"));
  for (const k of roomKeys) if (has(k)) rows.push(adRooms[k]);
  if (vagas) rows.push(`${plural(vagas, "vaga", "vagas")} de garagem`);
  for (const m of f.areas) rows.push(`${m.label}: ${formatArea(m.value, m.unit)}`);
  return rows;
}

function unique(rows: string[], seen = new Set<string>()) {
  return rows.filter((row) => {
    const key = itemKey(row);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function adSections(f: PublicAdFacts) {
  const typed = splitHighlights(f.highlights);
  const characteristics = unique(characteristicsOf(f));
  // O que já está em Características ou marcado não se repete quando também foi digitado.
  const seen = new Set(characteristics.map(itemKey));
  const differentials = unique(
    [
      ...(f.semiMobiliado ? ["Semi mobiliado"] : []),
      ...(f.mobiliado ? ["Mobiliado"] : []),
      ...differentialKeys.filter((k) => f.amenities.includes(k)).map((k) => adDifferentials[k]),
      ...(f.financiavel ? ["Financiável"] : []),
      ...(f.permuta ? ["Aceita permuta"] : []),
      ...typed.differentials.map(cleanItem),
    ],
    seen,
  );
  const remaining = unique([...typedLines(f.remaining), ...typed.remaining].map(remainingItem));
  return { characteristics, differentials, remaining };
}

/** Texto digitado que não vai à IA: rua, valor, telefone, e-mail ou link. */
const PRIVATE_TYPED = [
  /\b(?:rua|r\.|av\.?|avenida|travessa|rodovia|estrada|alameda)\s+\S/,
  /r\$|\breais\b/,
  /@|https?:|www\./,
  /\d{4,5}[-\s]?\d{4}/,
  /whats|telefone|celular|\bfone\b/,
];
const shareable = (text: string) => !PRIVATE_TYPED.some((rule) => rule.test(folded(text)));

/**
 * Texto que a IA recebe: dados públicos, sem valor nem notas internas. O que o corretor
 * digitou só vai quando não cita rua, valor ou contato; no anúncio o texto segue completo.
 */
export function adModelFacts(f: PublicAdFacts) {
  const sections = adSections(f);
  const { characteristics } = sections;
  const differentials = sections.differentials.filter(shareable);
  const remaining = sections.remaining.filter(shareable);
  return {
    finalidade: f.operacao,
    uso: f.finalidade,
    tipo: PROPERTY_TYPES.find((t) => folded(t) === folded(f.tipo)) ?? (f.tipo || "Imóvel"),
    bairro: f.local.bairro,
    cidade: f.local.cidade,
    uf: f.local.uf,
    sugestaoDoCorretor: shareable(f.impact) ? f.impact : "",
    caracteristicas: characteristics,
    diferenciais: differentials,
    permanecemNoImovel: remaining,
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

export const AD_HEADLINE_MAX = 120;
export const AD_PARAGRAPH_MAX = 600;
const numbersIn = (text: string) =>
  (text.match(/\d+(?:[.,]\d+)*/g) ?? []).map((t) =>
    String(Number(t.replace(/\.(?=\d{3}\b)/g, "").replace(",", "."))),
  );
const COUNT_WORDS: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5,
  seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
};
const COUNT_NOUNS: Array<[RegExp, keyof PublicAdFacts["counts"]]> = [
  [/^(?:dormitorio|quarto)/, "dormitorios"],
  [/^suite/, "suites"],
  [/^banheiro/, "banheiros"],
  [/^vaga/, "vagas"],
  [/^sala/, "salas"],
];
/** Termos que só podem aparecer quando estão no cadastro ou no texto do corretor. */
const CLAIMS: Array<[RegExp, (f: PublicAdFacts) => boolean]> = [
  [/piscina/, (f) => f.amenities.includes("piscina")],
  [/churrasqueira/, (f) => f.amenities.includes("churrasqueira")],
  [/gourmet/, (f) => f.amenities.includes("gourmet")],
  [/elevador/, (f) => f.amenities.includes("elevador")],
  [/lavanderia/, (f) => f.amenities.includes("lavanderia")],
  [/salao de festas/, (f) => f.amenities.includes("festas")],
  [/portao eletronico/, (f) => f.amenities.includes("portao")],
  [/climatizad|ar[- ]condicionado/, (f) => f.amenities.includes("climatizado")],
  [/monitorad/, (f) => f.amenities.includes("monitorado")],
  [/suite/, (f) => !!f.counts.suites],
  [/garage|vaga/, (f) => !!f.counts.vagas],
  [/mobiliad/, (f) => f.mobiliado || f.semiMobiliado],
  [/financi/, (f) => f.financiavel],
  [/permuta/, (f) => f.permuta],
];
const FORBIDDEN = [
  /r\$/,
  /@|https?:|www\./,
  /\d{4,5}[-\s]?\d{4}/,
  /whats|telefone|ligue|entre em contato|agend/,
  /caracteristicas cadastradas|conheca o imovel\.|conheca este imovel e confira/,
  /cordial imoveis|morar imoveis/,
  /#\w/,
];
const STREET = /\b(?:Rua|R\.|Av\.?|Avenida|Travessa|Rodovia|Estrada|Alameda)\s+[A-ZÀ-Ú0-9]/u;

/** Confere a abertura devolvida pela IA. Qualquer dúvida descarta a resposta. */
export function validateAdOpening(f: PublicAdFacts, raw: unknown): AdSuggestion | null {
  const parsed = adSuggestionSchema.safeParse(raw);
  if (!parsed.success) return null;
  const tidy = (s: string) =>
    s
      .replace(/\p{Extended_Pictographic}|\uFE0F/gu, "")
      .replace(/\s+/gu, " ")
      .trim();
  const headline = tidy(parsed.data.headline).replace(/^["“]|["”]$/gu, "");
  const paragraph = tidy(parsed.data.paragraph);
  if (headline.length < 8 || headline.length > AD_HEADLINE_MAX) return null;
  if (paragraph.length < 40 || paragraph.length > AD_PARAGRAPH_MAX) return null;
  const text = `${headline} ${paragraph}`;
  const plain = folded(text);
  if (STREET.test(text) || FORBIDDEN.some((rule) => rule.test(plain))) return null;

  const typed = folded([f.impact, f.highlights, f.remaining].join(" "));
  if (CLAIMS.some(([term, known]) => term.test(plain) && !known(f) && !term.test(typed)))
    return null;

  const known = new Set([
    ...Object.values(f.counts).flatMap((n) => (n === null ? [] : [String(n)])),
    ...f.areas.flatMap((m) => [String(m.value), ...numbersIn(formatArea(m.value, m.unit) ?? "")]),
    ...numbersIn([f.impact, f.highlights, f.remaining, f.tipo, ...Object.values(f.local)].join(" ")),
  ]);
  if (numbersIn(text).some((n) => !known.has(n))) return null;
  const stated =
    /\b(\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:(?:ampl|otim|bel|bo|grande|confortave)[a-z]*\s+)?(dormitorio|quarto|suite|banheiro|vaga|sala)/g;
  for (const [, amount, noun] of plain.matchAll(stated)) {
    const field = COUNT_NOUNS.find(([rule]) => rule.test(noun ?? ""))?.[1];
    const stated = /^\d+$/.test(amount ?? "") ? Number(amount) : COUNT_WORDS[amount ?? ""];
    if (field && stated !== undefined && stated !== f.counts[field] && !typed.includes(`${amount} ${noun}`))
      return null;
  }
  return { headline, paragraph };
}

const RESIDENTIAL = /^(casa|apartamento|kitnet|sobrado)/i;
const LISTED_PLACE = /^(bairro|loteamento|jardim|parque|centro|distrito|residencial|condom|vila|linha)/i;
function placeOf(f: PublicAdFacts) {
  const bairro = f.local.bairro;
  if (!bairro) return f.local.cidade ? `em ${f.local.cidade}` : "";
  if (!LISTED_PLACE.test(bairro)) return `no bairro ${bairro}`;
  return `${/^(vila|linha)/i.test(bairro) ? "na" : "no"} ${bairro}`;
}
function pick<T>(seed: string, options: readonly T[]): T {
  let h = 7;
  for (const c of seed) h = (h * 31 + (c.codePointAt(0) ?? 0)) >>> 0;
  return options[h % options.length]!;
}
const list = (items: string[]) =>
  items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
const lower = (s: string) => s.toLocaleLowerCase("pt-BR");

/** Abertura sem IA: usa a sugestão do corretor e só dados cadastrados. */
export function fallbackOpening(f: PublicAdFacts): AdSuggestion {
  const tipo = f.tipo || "Imóvel";
  const { dormitorios, suites, banheiros, vagas } = f.counts;
  const place = placeOf(f);
  const offer = f.operacao === "aluguel" ? "para alugar" : "à venda";
  const mainArea = f.areas[0];
  const strong = suites
    ? `com ${plural(suites, "suíte", "suítes")}`
    : dormitorios
      ? `com ${plural(dormitorios, "dormitório", "dormitórios")}`
      : mainArea
        ? `com ${formatArea(mainArea.value, mainArea.unit)}`
        : "";
  const seed = JSON.stringify([tipo, f.local, f.counts, f.areas, f.amenities, f.operacao]);
  const join = (...parts: string[]) => parts.filter(Boolean).join(" ");
  const headline = f.impact
    ? capitalize(f.impact).slice(0, AD_HEADLINE_MAX)
    : pick(seed, [
        join(tipo, strong, place),
        join(tipo, offer, strong ? `${strong},` : "", place).replace(/,$/, ""),
        `${join("Oportunidade", place)}: ${join(lower(tipo), strong)}`,
        ...(RESIDENTIAL.test(tipo) ? [`${join("More bem", place)}: ${join(lower(tipo), strong)}`] : []),
      ]);

  const where = [place, f.local.cidade && f.local.bairro ? `em ${f.local.cidade}${f.local.uf ? `/${f.local.uf}` : ""}` : ""]
    .filter(Boolean)
    .join(", ");
  const rooms = [
    dormitorios ? plural(dormitorios, "dormitório", "dormitórios") : "",
    suites ? plural(suites, "suíte", "suítes") : "",
    banheiros ? plural(banheiros, "banheiro", "banheiros") : "",
    vagas ? `${plural(vagas, "vaga", "vagas")} de garagem` : "",
  ].filter(Boolean);
  const comforts = f.amenities.slice(0, 3).map((k) => lower(adAmenities[k]));
  const sentences = [
    pick(`${seed}a`, [
      `${join(tipo, offer, where)}, com uma proposta que une localização e praticidade.`,
      `Esta é uma ótima opção ${offer === "à venda" ? "de compra" : "de locação"}: ${join(lower(tipo), where)}.`,
      `${join(tipo, where)}: uma oportunidade ${offer === "à venda" ? "de compra" : "de locação"} para quem valoriza boa localização.`,
    ]),
    rooms.length
      ? pick(`${seed}b`, [`O imóvel conta com ${list(rooms)}.`, `São ${list(rooms)}, em uma distribuição funcional.`])
      : mainArea
        ? `São ${formatArea(mainArea.value, mainArea.unit)} de ${lower(mainArea.label)}.`
        : "",
    comforts.length
      ? pick(`${seed}c`, [
          `Entre os destaques estão ${list(comforts)}.`,
          `Chamam atenção ${list(comforts)}.`,
        ])
      : "",
  ];
  return { headline, paragraph: sentences.filter(Boolean).join(" ") };
}

/** Corpo do anúncio no modelo oficial da Cordial e da Morar, sem o rodapé. */
export function adBody(f: PublicAdFacts, opening: AdSuggestion = fallbackOpening(f)) {
  const { characteristics, differentials, remaining } = adSections(f);
  const place = [
    f.local.bairro,
    [f.local.cidade, f.local.uf].filter(Boolean).join("/"),
  ]
    .filter(Boolean)
    .join(" – ");
  const block = (heading: string, mark: string, rows: string[]) =>
    rows.length ? [heading, ...rows.map((r) => `${mark} ${r}`)].join("\n") : "";
  return [
    opening.headline ? `✨ ${opening.headline}` : "",
    opening.paragraph,
    place ? `📍 ${place}` : "",
    block("🏡 Características do imóvel:", "🔹", characteristics),
    block("✨ Diferenciais:", "✔️", differentials),
    block("🛋️ Permanecem no imóvel:", "*", remaining),
  ]
    .filter(Boolean)
    .join("\n\n");
}

// O convite neutro fica no campo canônico. A projeção de cada canal o personaliza.
export const AD_VISIT = "📲 Entre em contato com a nossa equipe e agende sua visita.";
export const AD_NOTICE =
  "⚠️ As informações, características, valores e disponibilidade do imóvel poderão sofrer alterações sem aviso prévio. Consulte a equipe da imobiliária para confirmação dos dados e disponibilidade atualizada.";

const HAS_VISIT = /entre em contato|agend(?:e|ar) (?:sua|uma|a sua) visita/i;
const HAS_PRICE = /R\$\s*\d|sob consulta|💰/i;
const HAS_NOTICE = /sem aviso pr[eé]vio|poder[aã]o sofrer altera|podem mudar|sujeit[oa]s? a altera|⚠️/i;

/** Rodapé: acrescenta só o que o texto ainda não traz (convite, valor e aviso). */
export function canonicalAd(body: string, facts: PublicAdFacts) {
  const text = para(body);
  if (!text) return "";
  const { mode, value } = facts.price;
  const price =
    mode === "consulte"
      ? "💰 Valor sob consulta"
      : value !== null
        ? `💰 ${money.format(value)}${facts.operacao === "aluguel" ? " / mês" : ""}`
        : "";
  return [
    text,
    HAS_VISIT.test(text) ? "" : AD_VISIT,
    HAS_PRICE.test(text) ? "" : price,
    HAS_NOTICE.test(text) ? "" : AD_NOTICE,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Marcas citadas no texto, para avisar quando o anúncio vai para as duas. */
export function brandsMentioned(text: string) {
  // "pronta para morar" não é a imobiliária: vale só o nome completo.
  return (["cordial", "morar"] as const).filter((brand) =>
    new RegExp(`\\b(?:${brand} imoveis|imobiliaria ${brand})\\b`).test(folded(text)),
  );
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
      // Só entra quando marcado: anúncios já revisados mantêm a mesma impressão digital.
      ...(f.semiMobiliado ? ["semi"] : []),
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
