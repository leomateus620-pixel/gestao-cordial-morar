import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { PropertyWriteInput } from "@/types/property";
import {
  adExtrasSchema,
  adFactsInputSchema,
  adTextSchema,
  type AdReviewFacts,
} from "./registration-ad";

const propertyId = z.string().uuid();
const targets = z.array(z.enum(["cordial", "morar"])).max(2);
const draft = z.object({
  values: z
    .custom<Partial<PropertyWriteInput>>((v) => !!v && typeof v === "object" && !Array.isArray(v))
    .refine((v) => JSON.stringify(v).length <= 48_000, "Cadastro excede o tamanho permitido."),
  targets,
  text: adTextSchema,
  basedOn: z
    .custom<AdReviewFacts>(
      (value) =>
        !!value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        JSON.stringify(value).length <= 24_000,
    )
    .optional(),
});

export const getRegistrationAd = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ propertyId }))
  .handler(async ({ context, data }) => {
    const { readRegistrationAd } = await import("./registration-ad.server");
    return readRegistrationAd(context, data.propertyId);
  });

export const saveRegistrationAd = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      propertyId,
      draft,
      version: z.number().int().nonnegative(),
      propertyRevision: z.number().int().positive(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { saveRegistrationAdDraft } = await import("./registration-ad.server");
    return saveRegistrationAdDraft(
      context,
      data.propertyId,
      data.version,
      data.propertyRevision,
      data.draft,
    );
  });

export const getRegistrationAdPreview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(draft)
  .handler(async ({ context, data }) => {
    const { assertAdRole, previewRegistrationAd } = await import("./registration-ad.server");
    await assertAdRole(context);
    return previewRegistrationAd(data);
  });

export const getPropertyCaptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ propertyId }))
  .handler(async ({ context, data }) => {
    const { propertyCaptions } = await import("./registration-ad.server");
    return propertyCaptions(context, data.propertyId);
  });

export const generateRegistrationAd = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ facts: adFactsInputSchema, extras: adExtrasSchema }))
  .handler(async ({ context, data }) => {
    const { suggestRegistrationAd } = await import("./registration-ad.server");
    return suggestRegistrationAd(context, data.facts, data.extras);
  });

export const retryApprovedImobiAd = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      propertyId,
      brand: z.enum(["cordial", "morar"]),
      revision: z.number().int().positive(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { imobiIntegrationEnabled } = await import("@/lib/imobibrasil/integration-switch");
    if (!imobiIntegrationEnabled()) throw new Error("A integração ImobiBrasil está desligada.");
    const { adRpc, readRegistrationAd } = await import("./registration-ad.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { kickWorker } = await import("./sync-helpers.server");
    await readRegistrationAd(context, data.propertyId);
    const queued = await adRpc<boolean>("property_registration_ad_imobi_retry", {
      _property_id: data.propertyId,
      _actor: context.userId,
      _brand: data.brand,
      _revision: data.revision,
    });
    if (queued) await kickWorker(supabaseAdmin as never);
    return { queued };
  });
