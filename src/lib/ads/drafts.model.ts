import { z } from "zod";

export const metaDestinations = {
  website: {
    label: "Site · Tráfego",
    objective: "OUTCOME_TRAFFIC",
    optimization: "LINK_CLICKS",
    type: "WEBSITE",
  },
  lead_form: {
    label: "Formulário instantâneo · Leads",
    objective: "OUTCOME_LEADS",
    optimization: "LEAD_GENERATION",
    type: "ON_AD",
  },
  instagram_profile: {
    label: "Perfil do Instagram · Visitas",
    objective: "OUTCOME_TRAFFIC",
    optimization: "PROFILE_VISIT",
    type: "INSTAGRAM_PROFILE",
  },
  whatsapp: {
    label: "WhatsApp · Conversas",
    objective: "OUTCOME_ENGAGEMENT",
    optimization: "CONVERSATIONS",
    type: "WHATSAPP",
  },
  post_engagement: {
    label: "Publicação · Engajamento",
    objective: "OUTCOME_ENGAGEMENT",
    optimization: "POST_ENGAGEMENT",
    type: "ON_POST",
  },
} as const;
const destinationSchema = z.enum([
  "website",
  "lead_form",
  "instagram_profile",
  "whatsapp",
  "post_engagement",
]);
export const metaPlacementLabels = {
  facebook_feed: "Feed do Facebook",
  facebook_story: "Stories do Facebook",
  facebook_reels: "Reels do Facebook",
  instagram_stream: "Feed do Instagram",
  instagram_story: "Stories do Instagram",
  instagram_reels: "Reels do Instagram",
} as const;
const placement = z.enum([
  "facebook_feed",
  "facebook_story",
  "facebook_reels",
  "instagram_stream",
  "instagram_story",
  "instagram_reels",
]);
const region = z
  .object({ key: z.string().regex(/^\d{1,30}$/), name: z.string().min(1).max(120) })
  .strict();
const publication = z
  .object({
    platform: z.enum(["facebook", "instagram"]),
    id: z.string().regex(/^\d{1,80}(?:_\d{1,80})?$/),
  })
  .strict();

export function availableMetaPlacements(
  destination: keyof typeof metaDestinations,
  source?: "facebook" | "instagram",
) {
  return (Object.keys(metaPlacementLabels) as Array<keyof typeof metaPlacementLabels>).filter(
    (key) => {
      if (destination === "instagram_profile") return key.startsWith("instagram_");
      if (source)
        return source === "facebook" ? key === "facebook_feed" : key === "instagram_stream";
      if (destination === "lead_form") return key === "facebook_feed";
      return true;
    },
  );
}

const offsetDate = z.string().datetime({ offset: true });
export const metaAdDraftPayloadSchema = z
  .object({
    name: z.string().trim().min(3).max(150),
    destination: destinationSchema,
    websiteUrl: z
      .url()
      .max(2000)
      .refine((value) => {
        if (!URL.canParse(value)) return false;
        const u = new URL(value);
        return (
          u.protocol === "https:" &&
          !u.username &&
          !u.password &&
          !u.searchParams.has("access_token")
        );
      }, "Use um destino HTTPS público, sem credenciais.")
      .optional(),
    formId: z
      .string()
      .regex(/^\d{1,80}$/)
      .optional(),
    pageId: z.string().regex(/^\d{1,80}$/),
    country: z.literal("BR"),
    regions: z.array(region).max(8).optional(),
    placements: z.array(placement).min(1).max(6).optional(),
    publication: publication.optional(),
    budget: z
      .object({
        kind: z.enum(["daily", "lifetime"]),
        amountMinor: z.string().regex(/^[1-9]\d{0,8}$/, "Informe centavos inteiros (BRL)."),
        currency: z.literal("BRL"),
        startTime: offsetDate,
        endTime: offsetDate.optional(),
      })
      .strict(),
    creative: z
      .object({
        imageHash: z
          .string()
          .regex(/^[a-zA-Z0-9_-]{8,128}$/)
          .optional(),
        title: z.string().trim().min(1).max(100).optional(),
        message: z.string().trim().min(1).max(2000).optional(),
        callToAction: z.enum(["LEARN_MORE", "CONTACT_US"]),
      })
      .strict(),
    housingConfirmed: z.literal(true),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (["website", "lead_form"].includes(value.destination) && !value.websiteUrl)
      ctx.addIssue({ code: "custom", path: ["websiteUrl"], message: "Informe um endereço HTTPS." });
    if (
      value.publication
        ? value.destination !== "post_engagement"
        : value.destination === "post_engagement"
    )
      ctx.addIssue({
        code: "custom",
        path: ["publication"],
        message: "Use uma publicação vinculada com o objetivo de engajamento.",
      });
    if (value.regions && value.regions.length === 0)
      ctx.addIssue({
        code: "custom",
        path: ["regions"],
        message: "Selecione uma região ou Brasil inteiro.",
      });
    const available = availableMetaPlacements(value.destination, value.publication?.platform);
    if (value.placements?.some((key) => !available.includes(key)))
      ctx.addIssue({
        code: "custom",
        path: ["placements"],
        message: "Revise os posicionamentos para este destino.",
      });
    if (!value.publication) {
      for (const key of ["imageHash", "title", "message"] as const)
        if (!value.creative[key])
          ctx.addIssue({
            code: "custom",
            path: ["creative", key],
            message: "Preencha este campo.",
          });
    }
    if (value.destination === "lead_form" && !value.formId)
      ctx.addIssue({
        code: "custom",
        path: ["formId"],
        message: "Selecione um formulário mapeado.",
      });
    if (value.budget.kind === "lifetime" && !value.budget.endTime)
      ctx.addIssue({
        code: "custom",
        path: ["budget", "endTime"],
        message: "Orçamento total exige término.",
      });
    if (
      value.budget.endTime &&
      Date.parse(value.budget.endTime) <= Date.parse(value.budget.startTime)
    )
      ctx.addIssue({
        code: "custom",
        path: ["budget", "endTime"],
        message: "Término deve ser posterior ao início.",
      });
  });
export type MetaAdDraftPayload = z.infer<typeof metaAdDraftPayloadSchema>;
export const metaAdDraftInputSchema = z
  .object({
    name: z.string().max(150).optional(),
    destination: destinationSchema.optional(),
    websiteUrl: z.string().max(2000).optional(),
    formId: z
      .string()
      .regex(/^\d{1,80}$/)
      .optional(),
    pageId: z
      .string()
      .regex(/^\d{1,80}$/)
      .optional(),
    country: z.literal("BR").optional(),
    regions: z.array(region).max(8).optional(),
    placements: z.array(placement).max(6).optional(),
    publication: publication.optional(),
    housingConfirmed: z.boolean().optional(),
    budget: z
      .object({
        kind: z.enum(["daily", "lifetime"]).optional(),
        amountMinor: z
          .string()
          .regex(/^\d{0,9}$/)
          .optional(),
        currency: z.literal("BRL").optional(),
        startTime: z.string().max(50).optional(),
        endTime: z.string().max(50).optional(),
      })
      .strict()
      .optional(),
    creative: z
      .object({
        imageHash: z.string().max(128).optional(),
        title: z.string().max(100).optional(),
        message: z.string().max(2000).optional(),
        callToAction: z.enum(["LEARN_MORE", "CONTACT_US"]).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type MetaAdDraftInput = z.infer<typeof metaAdDraftInputSchema>;
export type MetaAdDraftStatus =
  | "rascunho"
  | "enviando"
  | "pausado_na_meta"
  | "ativo"
  | "parcial"
  | "incerto"
  | "falhou";
export type MetaAdStep = "campaign" | "adset" | "creative" | "ad";
export const META_AD_STEPS: MetaAdStep[] = ["campaign", "adset", "creative", "ad"];
export type MetaJson = string | number | boolean | null | MetaJson[] | { [key: string]: MetaJson };
export type MetaCommandStep = {
  state: "sending" | "done" | "failed" | "uncertain";
  id?: string;
  error?: string;
  snapshot?: Record<string, MetaJson>;
};
export type MetaAdCommand = {
  id: string;
  draft_id: string;
  draft_revision: number;
  kind: "create_paused" | "set_delivery" | "change_budget";
  state: string;
  steps: Partial<Record<MetaAdStep, MetaCommandStep>>;
  payload: Record<string, MetaJson>;
  last_error: string | null;
  created_at: string;
  updated_at: string;
};
export type MetaAdDraft = {
  id: string;
  connection_id: string;
  imobiliaria: "cordial" | "morar";
  account_id: string;
  page_id: string;
  revision: number;
  status: MetaAdDraftStatus;
  payload: MetaAdDraftInput;
  created_by: string;
  updated_at: string;
  created_at: string;
  commands?: MetaAdCommand[];
};

export function externalObjectName(name: string, commandId: string, step: MetaAdStep): string {
  return `${name.slice(0, 150)} [GC:${commandId}:${step}]`;
}
/** Strict fixed product combinations; SDK enum availability does not prove account access. */
export type MetaTargetAssets = { instagram?: { id: string; username: string }; whatsapp?: string };
export function creationStepPayload(
  step: MetaAdStep,
  draft: MetaAdDraftPayload,
  commandId: string,
  ids: Partial<Record<MetaAdStep, string>>,
  assets: MetaTargetAssets = {},
): Record<string, string> {
  const name = externalObjectName(draft.name, commandId, step);
  const lead = draft.destination === "lead_form";
  const instagram = draft.destination === "instagram_profile";
  const whatsapp = draft.destination === "whatsapp";
  const destination = metaDestinations[draft.destination];
  const placements = draft.placements ?? [
    availableMetaPlacements(draft.destination, draft.publication?.platform)[0],
  ];
  const facebook = placements
    .filter((item) => item.startsWith("facebook_"))
    .map((item) => item.slice(9));
  const ig = placements
    .filter((item) => item.startsWith("instagram_"))
    .map((item) => item.slice(10));
  const promoted = instagram
    ? { page_id: draft.pageId }
    : whatsapp
      ? { page_id: draft.pageId, whatsapp_phone_number: assets.whatsapp }
      : lead
        ? { page_id: draft.pageId }
        : null;
  if (step === "campaign")
    return {
      name,
      objective: destination.objective,
      status: "PAUSED",
      special_ad_categories: JSON.stringify(["HOUSING"]),
      special_ad_category_country: JSON.stringify(["BR"]),
      buying_type: "AUCTION",
      is_adset_budget_sharing_enabled: "false",
    };
  if (step === "adset") {
    if (!ids.campaign) throw new Error("Campanha ainda não confirmada.");
    return {
      name,
      campaign_id: ids.campaign,
      status: "PAUSED",
      billing_event: "IMPRESSIONS",
      optimization_goal: destination.optimization,
      destination_type: destination.type,
      bid_strategy: "LOWEST_COST_WITHOUT_CAP",
      [draft.budget.kind === "daily" ? "daily_budget" : "lifetime_budget"]:
        draft.budget.amountMinor,
      start_time: draft.budget.startTime,
      ...(draft.budget.endTime ? { end_time: draft.budget.endTime } : {}),
      targeting: JSON.stringify({
        geo_locations: draft.regions?.length
          ? { regions: draft.regions.map(({ key }) => ({ key })) }
          : { countries: ["BR"] },
        publisher_platforms: [
          ...(facebook.length ? ["facebook"] : []),
          ...(ig.length ? ["instagram"] : []),
        ],
        ...(facebook.length ? { facebook_positions: facebook } : {}),
        ...(ig.length ? { instagram_positions: ig } : {}),
      }),
      ...(promoted ? { promoted_object: JSON.stringify(promoted) } : {}),
    };
  }
  if (step === "creative") {
    if (draft.publication)
      return draft.publication.platform === "facebook"
        ? { name, object_story_id: draft.publication.id }
        : {
            name,
            source_instagram_media_id: draft.publication.id,
            instagram_user_id: assets.instagram!.id,
          };
    const link = instagram
      ? `https://www.instagram.com/${assets.instagram?.username}/`
      : whatsapp
        ? `https://wa.me/${assets.whatsapp}`
        : draft.websiteUrl;
    return {
      name,
      object_story_spec: JSON.stringify({
        page_id: draft.pageId,
        ...(ig.length && assets.instagram ? { instagram_user_id: assets.instagram.id } : {}),
        link_data: {
          image_hash: draft.creative.imageHash,
          link,
          name: draft.creative.title,
          message: draft.creative.message,
          call_to_action: {
            type: whatsapp
              ? "WHATSAPP_MESSAGE"
              : instagram
                ? "VIEW_INSTAGRAM_PROFILE"
                : draft.creative.callToAction,
            value: lead
              ? { lead_gen_form_id: draft.formId }
              : whatsapp
                ? { app_destination: "WHATSAPP" }
                : { link },
          },
        },
      }),
    };
  }
  if (!ids.adset || !ids.creative) throw new Error("Conjunto e criativo ainda não confirmados.");
  return {
    name,
    adset_id: ids.adset,
    creative: JSON.stringify({ creative_id: ids.creative }),
    status: "PAUSED",
  };
}
export function commandMayResume(steps: MetaAdCommand["steps"]): boolean {
  return !Object.values(steps).some(
    (step) => step?.state === "sending" || step?.state === "uncertain",
  );
}
export function confirmedIds(steps: MetaAdCommand["steps"]): Partial<Record<MetaAdStep, string>> {
  return Object.fromEntries(
    Object.entries(steps)
      .filter(([, step]) => step?.state === "done" && step.id)
      .map(([key, step]) => [key, step!.id]),
  );
}
