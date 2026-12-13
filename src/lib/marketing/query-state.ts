import { calendarDay, comparisonFor, validateMarketingPeriod } from "./period-control";
import { z } from "zod";
import { comparisonRanges, currentCompetence } from "@/services/marketing-insights";

const marketingSearchObject = z.object({
  area: z.enum(["overview", "campaigns", "leads", "reports", "wallet"]).catch("overview"),
  agency: z.enum(["todas", "cordial", "morar"]).optional(),
  competence: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .catch(() => currentCompetence()),
  comparison: z.enum(["duration", "month", "off"]).catch("duration"),
  history: z.literal("all").optional().catch(undefined),
  observed: z.literal("yes").optional().catch(undefined),
  since: z.iso.date().optional().catch(undefined),
  until: z.iso.date().optional().catch(undefined),
  search: z.string().max(100).catch(""),
  platform: z.enum(["", "meta", "google", "manual"]).catch(""),
  status: z.string().max(40).catch(""),
  accountId: z
    .string()
    .regex(/^(?:[0-9]{1,80})?$/)
    .catch(""),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
  leadStatus: z
    .enum(["", "queued", "processing", "unassigned", "imported", "review", "failed", "quarantined"])
    .catch(""),
  leadSearch: z.string().max(100).catch(""),
  leadFormId: z
    .string()
    .regex(/^(?:[0-9]{1,80})?$/)
    .catch(""),
  leadCampaignId: z.union([z.string().uuid(), z.literal("")]).catch(""),
  leadBrokerId: z.union([z.string().uuid(), z.literal("")]).catch(""),
  leadPage: z.coerce.number().int().min(1).max(10000).catch(1),
  sort: z.enum(["leads", "name", "updated", "spend", "clicks"]).catch("leads"),
  googleSort: z
    .enum([
      "name_asc",
      "name_desc",
      "status_asc",
      "updated_desc",
      "cost_desc",
      "impressions_desc",
      "clicks_desc",
      "conversions_desc",
      "ctr_desc",
      "cpc_desc",
      "cost_per_conversion_desc",
    ])
    .optional()
    .catch(undefined),
  googleCampaignId: z
    .union([z.string().uuid(), z.literal("")])
    .optional()
    .catch(undefined),
});
export const marketingSearchSchema = marketingSearchObject;
export type MarketingDashboardQuery = z.infer<typeof marketingSearchSchema>;
export function changeMarketingQuery(
  current: MarketingDashboardQuery,
  patch: Partial<MarketingDashboardQuery>,
): MarketingDashboardQuery {
  const resetCampaignPage = [
    "agency",
    "competence",
    "since",
    "until",
    "search",
    "platform",
    "status",
    "accountId",
    "googleSort",
    "sort",
    "history",
    "observed",
  ].some(
    (key) =>
      key in patch && patch[key as keyof typeof patch] !== current[key as keyof typeof current],
  );
  const resetLeadPage = [
    "agency",
    "accountId",
    "platform",
    "competence",
    "since",
    "until",
    "history",
    "leadStatus",
    "leadSearch",
    "leadFormId",
    "leadCampaignId",
    "leadBrokerId",
  ].some(
    (key) =>
      key in patch && patch[key as keyof typeof patch] !== current[key as keyof typeof current],
  );
  return marketingSearchSchema.parse({
    ...current,
    // An account identifier has meaning only within its platform. Never carry it
    // into a new platform implicitly, even when navigation originates outside the selector.
    ...(((patch.platform !== undefined && patch.platform !== current.platform) ||
      (patch.agency !== undefined && patch.agency !== current.agency)) &&
    patch.accountId === undefined
      ? { accountId: "" }
      : {}),
    ...(patch.platform === "google" && current.platform !== "google" && patch.status === undefined
      ? { status: "" }
      : {}),
    ...((patch.accountId !== undefined && patch.accountId !== current.accountId) ||
    (patch.agency !== undefined && patch.agency !== current.agency) ||
    (patch.platform !== undefined && patch.platform !== current.platform)
      ? { googleSort: undefined }
      : {}),
    ...(resetCampaignPage ? { page: 1 } : {}),
    ...("since" in patch || "until" in patch || "competence" in patch || "history" in patch
      ? { observed: undefined }
      : {}),
    ...(resetCampaignPage && current.googleCampaignId ? { googleCampaignId: "" } : {}),
    ...(resetLeadPage ? { leadPage: 1 } : {}),
    ...patch,
  });
}

export function marketingQueryRanges(
  query: Pick<MarketingDashboardQuery, "competence" | "since" | "until"> &
    Partial<Pick<MarketingDashboardQuery, "comparison" | "history">>,
  now = new Date(),
  timeZone = "America/Sao_Paulo",
) {
  const { current: month } = comparisonRanges(query.competence, now, timeZone);
  const current =
    query.history === "all"
      ? { since: calendarDay(now, timeZone), until: calendarDay(now, timeZone) }
      : query.since && query.until && !validateMarketingPeriod(query.since, query.until)
        ? { since: query.since, until: query.until }
        : month;
  return { current, previous: comparisonFor(current, query.comparison ?? "duration") };
}
