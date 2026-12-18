import { z } from "zod";

const optionalNumber = z.preprocess(
  (v) => (v === "" || v == null ? undefined : v),
  z.coerce.number().finite().min(0).max(1e12).optional(),
);
const optionalText = z.preprocess(
  (v) => (v === "" || v == null ? undefined : v),
  z.string().trim().max(100).optional(),
);
const emptyToUndefined = (v: unknown) => (v === "" || v == null ? undefined : v);
const choice = z.preprocess(emptyToUndefined, z.enum(["sim", "nao"]).optional());
export const siteOrderSchema = z.enum([
  "recentes",
  "preco_asc",
  "preco_desc",
  "codigo_asc",
  "codigo_desc",
  "area_desc",
]);
export const searchSchema = z
  .object({
    finalidade: z.preprocess(emptyToUndefined, z.enum(["venda", "aluguel"]).optional()),
    tipo: optionalText,
    cidade: optionalText,
    bairro: optionalText,
    referencia: optionalText,
    exata: z.preprocess(emptyToUndefined, z.enum(["sim", "nao"]).default("sim")),
    q: optionalText,
    dormitorios: optionalNumber,
    contagem: z.preprocess(emptyToUndefined, z.enum(["minima", "exata"]).default("minima")),
    banheiros: optionalNumber,
    suites: optionalNumber,
    vagas: optionalNumber,
    precoMin: optionalNumber,
    precoMax: optionalNumber,
    areaMin: optionalNumber,
    areaMax: optionalNumber,
    areaTipo: z.preprocess(
      emptyToUndefined,
      z.enum(["util", "total", "construida", "terreno"]).default("construida"),
    ),
    mobiliado: choice,
    permuta: choice,
    financiamento: choice,
    fotos: choice,
    estagio: optionalText,
    valorModo: z.preprocess(emptyToUndefined, z.enum(["fixo", "consulte"]).optional()),
    destaque: choice,
    ordem: siteOrderSchema.default("recentes"),
    pagina: z.coerce.number().int().min(1).max(10000).default(1),
    visualizacao: z.enum(["grade", "lista"]).default("grade"),
  })
  .superRefine((v, ctx) => {
    for (const [min, max] of [
      ["precoMin", "precoMax"],
      ["areaMin", "areaMax"],
    ] as const) {
      if (v[min] != null && v[max] != null && v[min]! > v[max]!)
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [max],
          message: "O máximo deve ser maior ou igual ao mínimo.",
        });
    }
    for (const k of ["dormitorios", "banheiros", "suites", "vagas"] as const)
      if (v[k] != null && (!Number.isInteger(v[k]) || v[k]! > 100))
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [k],
          message: "Informe um inteiro entre 0 e 100.",
        });
  });
export type SiteSearch = z.infer<typeof searchSchema>;
export const defaultSearch = searchSchema.parse({});
export function searchParams(value: Partial<SiteSearch>): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(value))
    if (
      v !== undefined &&
      v !== "" &&
      (k === "ordem" || v !== defaultSearch[k as keyof SiteSearch])
    )
      params.set(k, String(v));
  return params.toString();
}
export const mediaSchema = z.object({
  enhancement: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  focalX: z.number().min(0).max(1).nullish(),
  focalY: z.number().min(0).max(1).nullish(),
  id: z.string().uuid(),
  version: z.string().regex(/^[a-f0-9]{32}$/),
  width: z.number().positive().nullable(),
  height: z.number().positive().nullable(),
  position: z.number().int().min(0),
});
const nullableNumber = z.number().finite().nonnegative().nullable();
export const publicResponsibleSchema = z.object({
  kind: z.enum(["person", "team"]),
  name: z.string().min(1).max(100),
  role: z.string().max(100),
  whatsapp: z.string().regex(/^\d{10,15}$/),
  photoUrl: z
    .string()
    .url()
    .startsWith("https://")
    .max(1000)
    .refine((value) => {
      const url = new URL(value);
      return (
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash &&
        !/\/storage\/v1\/object\/(?:sign|authenticated)\//.test(url.pathname)
      );
    }, "Use uma foto pública aprovada, sem credenciais ou link privado assinado.")
    .nullable(),
});
export type PublicResponsible = z.infer<typeof publicResponsibleSchema>;
// This allowlist is also parsed on the server. Internal data cannot survive serialization.
const areaUnitSchema = z.enum(["m2", "ha"]).nullable().optional().catch(null);
export const publicPropertySchema = z.object({
  id: z.string().uuid(),
  reference: z.string().max(80),
  operation: z.enum(["venda", "aluguel"]),
  type: z.string().nullable(),
  city: z.string().nullable(),
  district: z.string().nullable(),
  state: z.string().nullable(),
  address: z.string().nullable(),
  price: nullableNumber,
  priceMode: z.enum(["fixo", "consulte"]),
  bedrooms: nullableNumber,
  bathrooms: nullableNumber,
  suites: nullableNumber,
  parking: nullableNumber,
  areas: z.object({
    util: nullableNumber,
    total: nullableNumber,
    construida: nullableNumber,
    terreno: nullableNumber,
  }),
  /** Unidade de exibição de cada área; os valores de `areas` vêm sempre em m². */
  areaUnits: z
    .object({
      util: areaUnitSchema,
      total: areaUnitSchema,
      construida: areaUnitSchema,
      terreno: areaUnitSchema,
    })
    .optional(),
  furnished: z.boolean().nullable(),
  exchange: z.boolean().nullable(),
  financing: z.boolean().nullable(),
  stage: z.string().nullable(),
  featured: z.boolean(),
  publishedAt: z.string(),
  description: z.string(),
  features: z.array(z.string()),
  cover: mediaSchema.nullable(),
  photoCount: z.number().int().nonnegative(),
  hasTour: z.boolean().optional(),
  responsible: publicResponsibleSchema.nullable().optional(),
});
export type PublicProperty = z.infer<typeof publicPropertySchema>;
export type PublicMedia = z.infer<typeof mediaSchema>;
export const publicVideoSchema = z.object({
  id: z.string().uuid(),
  version: z.string().regex(/^[a-f0-9]{32}$/),
  type: z.literal("video"),
  mime: z.literal("video/mp4"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  duration: z.number().positive().max(180),
  poster: mediaSchema.nullable(),
});
export type PublicVideo = z.infer<typeof publicVideoSchema>;
export const publicTourSchema = z.object({
  type: z.literal("equirectangular"),
  media: mediaSchema.refine(
    (media) => media.width != null && media.height != null && media.width === media.height * 2,
    "Panorama requer dimensão 2:1 verificada.",
  ),
});
export type PublicTour = z.infer<typeof publicTourSchema>;
export type PublicDetail = PublicProperty & {
  images: PublicMedia[];
  videos?: PublicVideo[];
  galleryUnavailable?: boolean;
};
const publicFacet = z.object({ value: z.string().max(100), count: z.number().int().nonnegative() });
export const publicFacetsSchema = z.object({
  types: z.array(publicFacet),
  cities: z.array(publicFacet),
  districts: z.array(publicFacet.extend({ city: z.string().max(100) })),
  stages: z.array(z.string().max(100)),
  total: z.number().int().nonnegative(),
});
export type SiteFacets = {
  types: Array<{ value: string; count: number }>;
  cities: Array<{ value: string; count: number }>;
  districts: Array<{ value: string; city: string; count: number }>;
  stages: string[];
  total: number;
};
export type SiteCatalog = {
  items: PublicProperty[];
  total: number;
  page: number;
  pageSize: number;
};
export type PublicSummaries = { items: PublicProperty[]; missingIds: string[] };
const priceStepsSchema = z
  .array(z.number().finite().positive().max(1e12))
  .min(1)
  .max(12)
  .refine(
    (steps) => steps.every((value, index) => index === 0 || value > steps[index - 1]),
    "Informe tetos distintos em ordem crescente.",
  );
const httpsUrl = z.string().url().startsWith("https://").max(500);
export const bannerSchema = z
  .object({
    id: z.string().uuid(),
    imageUrl: httpsUrl,
    mobileImageUrl: z.union([httpsUrl, z.literal("")]).default(""),
    title: z.string().trim().max(80).default(""),
    caption: z.string().trim().max(160).default(""),
    // Link interno do site (/buscar?...) ou https externo.
    href: z
      .union([
        z
          .string()
          .regex(/^\/(?!\/)[^\s]*$/)
          .max(300),
        httpsUrl,
        z.literal(""),
      ])
      .default(""),
    alt: z.string().trim().min(3).max(140),
    startsAt: z.string().datetime({ offset: true }).nullable().default(null),
    endsAt: z.string().datetime({ offset: true }).nullable().default(null),
    active: z.boolean().default(true),
  })
  .refine(
    (b) => !b.startsAt || !b.endsAt || b.startsAt < b.endsAt,
    "O fim precisa ser depois do início.",
  );
export type SiteBanner = z.infer<typeof bannerSchema>;
const show = z.boolean().default(true);
const homeVisibility = z.object({
  featured: show,
  districts: show,
  more: show,
  recent: show,
  banners: show,
  contact: show,
});
const resultVisibility = z.object({ reference: show, characteristics: show });
const detailVisibility = z.object({
  dimensions: show,
  description: show,
  features: show,
  contact: show,
});
export const siteVisibilitySchema = z.object({
  home: homeVisibility.prefault({}),
  results: resultVisibility.prefault({}),
  detail: detailVisibility.prefault({}),
});
export const settingsSchema = z.object({
  visibility: siteVisibilitySchema.prefault({}),
  brand: z.string().max(80).default("Cordial Imóveis"),
  tagline: z.string().max(140).default("Sentir-se em casa!"),
  phone: z.string().max(30).default(""),
  whatsapp: z
    .string()
    .regex(/^\d{10,15}$|^$/)
    .default(""),
  email: z.union([z.string().email(), z.literal("")]).default(""),
  address: z.string().max(250).default(""),
  hours: z.string().max(160).default(""),
  creci: z.string().max(60).default(""),
  about: z.string().max(6000).default(""),
  privacy: z.string().max(20000).default(""),
  instagram: z.union([z.string().url().startsWith("https://"), z.literal("")]).default(""),
  facebook: z.union([z.string().url().startsWith("https://"), z.literal("")]).default(""),
  heroPropertyId: z.string().uuid().nullable().default(null),
  featuredMode: z.enum(["recentes", "editorial"]).default("recentes"),
  featuredPropertyIds: z
    .array(z.string().uuid().nullable())
    .max(9)
    .refine((ids) => {
      const selected = ids.filter((id) => id !== null);
      return new Set(selected).size === selected.length;
    }, "Não repita imóveis na seleção editorial.")
    .default([]),
  analyticsMeasurementId: z
    .string()
    .regex(/^G-[A-Z0-9]{5,20}$|^$/)
    .default(""),
  analyticsManualEventsOnly: z.boolean().default(false),
  priceSteps: z
    .object({
      venda: priceStepsSchema.default([200000, 400000, 600000, 1000000]),
      aluguel: priceStepsSchema.default([1000, 2000, 3000, 5000]),
    })
    .default({ venda: [200000, 400000, 600000, 1000000], aluguel: [1000, 2000, 3000, 5000] }),
  links: z
    .array(z.object({ label: z.string().max(100), url: z.string().url().startsWith("https://") }))
    .max(12)
    .default([]),
  // SEO da home: título usado inteiro (sem sufixo da marca) quando preenchido.
  homeTitle: z.string().trim().max(60).default(""),
  homeDescription: z.string().trim().max(160).default(""),
  socialImageUrl: z
    .union([z.string().url().startsWith("https://").max(500), z.literal("")])
    .default(""),
  youtube: z.union([z.string().url().startsWith("https://").max(500), z.literal("")]).default(""),
  tiktok: z.union([z.string().url().startsWith("https://").max(500), z.literal("")]).default(""),
  linkedin: z.union([z.string().url().startsWith("https://").max(500), z.literal("")]).default(""),
  googleSiteVerification: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{20,100}$|^$/)
    .default(""),
  bingSiteVerification: z
    .string()
    .trim()
    .regex(/^[A-F0-9]{32}$|^$/)
    .default(""),
  metaPixelId: z
    .string()
    .trim()
    .regex(/^\d{10,20}$|^$/)
    .default(""),
  gtmContainerId: z
    .string()
    .trim()
    .regex(/^GTM-[A-Z0-9]{4,10}$|^$/)
    .default(""),
  // SEO individual por imóvel (vazio = automático).
  seoOverrides: z
    .array(
      z.object({
        publicId: z.string().uuid(),
        title: z.string().trim().max(70).default(""),
        description: z.string().trim().max(160).default(""),
      }),
    )
    .max(500)
    .refine((l) => new Set(l.map((o) => o.publicId)).size === l.length, "Imóvel repetido no SEO.")
    .default([]),
  banners: z.array(bannerSchema).max(8).default([]),
  // Busca: ordenação padrão, atalhos e tipos por finalidade (vazio = todos).
  searchDefaultOrder: siteOrderSchema.default("recentes"),
  quickSearches: z
    .array(
      z.object({
        label: z.string().trim().min(2).max(40),
        finalidade: z.enum(["venda", "aluguel"]),
        tipo: z.string().trim().max(100).default(""),
        cidade: z.string().trim().max(100).default(""),
        bairro: z.string().trim().max(100).default(""),
      }),
    )
    .max(8)
    .default([]),
  searchTypes: z
    .object({
      venda: z.array(z.string().max(100)).max(40).default([]),
      aluguel: z.array(z.string().max(100)).max(40).default([]),
    })
    .default({ venda: [], aluguel: [] }),
  // Destaques: quantos dos cinco devem ser de venda e de aluguel (0 = sem preferência).
  featuredMix: z
    .object({
      venda: z.number().int().min(0).max(5).default(0),
      aluguel: z.number().int().min(0).max(5).default(0),
    })
    .refine((m) => m.venda + m.aluguel <= 5, "A soma de venda e aluguel não pode passar de cinco.")
    .default({ venda: 0, aluguel: 0 }),
});
/** Accepts the bare code or the full <meta ... content="..."> tag pasted by the admin. */
export function verificationCode(input: string): string {
  const m = /content\s*=\s*["']([^"']+)["']/i.exec(input);
  return (m ? m[1] : input).trim();
}
export type SiteSettings = z.infer<typeof settingsSchema>;
export type SitePage = {
  slug: string;
  kind: "page" | "news" | "district";
  title: string;
  summary: string;
  body: string;
  publishedAt: string | null;
};
export type SiteBootstrap = {
  recommendationsAuto?: boolean;
  recommendationsDisabled?: boolean;
  settings: SiteSettings;
  facets: SiteFacets;
  available: boolean;
  canonicalOrigin: string | null;
  indexable: boolean;
};
export const visitDays = [
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
  "Domingo",
] as const;
export const visitShifts = ["Manhã", "Tarde", "Noite"] as const;
export const leadSchema = z
  .object({
    requestId: z.string().uuid(),
    name: z.string().trim().min(2).max(120),
    phone: z
      .string()
      .trim()
      .max(25)
      .refine((v) => /^\+?[\d\s()-]{10,25}$/.test(v) && v.replace(/\D/g, "").length >= 10),
    email: z.union([z.string().email().max(200), z.literal("")]).default(""),
    message: z.string().trim().min(10).max(3000),
    kind: z.enum(["contato", "interesse", "captacao"]),
    reference: z.string().max(80).optional(),
    visit: z
      .strictObject({ day: z.enum(visitDays).optional(), shift: z.enum(visitShifts).optional() })
      .optional(),
    propertyId: z.string().uuid().optional(),
    operation: z.enum(["venda", "aluguel"]).optional(),
    propertyType: z.string().max(100).optional(),
    city: z.string().max(100).optional(),
    consent: z.literal(true),
    website: z.string().max(0).default(""),
    entryPath: z
      .string()
      .max(500)
      .regex(/^\/(?!\/)[^\r\n]*$/),
    campaign: z
      .object({
        utm_source: z.string().max(100).optional(),
        utm_medium: z.string().max(100).optional(),
        utm_campaign: z.string().max(100).optional(),
      })
      .default({}),
  })
  .superRefine((v, c) => {
    if (
      v.visit &&
      (v.kind !== "interesse" || !v.operation || !v.reference || v.message.length > 2700)
    )
      c.addIssue({ code: "custom", path: ["visit"], message: "Confira os dados da visita." });
    if (v.kind === "interesse" && !v.propertyId)
      c.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["propertyId"],
        message: "Selecione o imóvel.",
      });
  });
export type SiteLead = z.infer<typeof leadSchema>;
