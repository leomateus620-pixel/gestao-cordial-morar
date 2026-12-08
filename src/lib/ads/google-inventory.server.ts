import { microsDecimal, searchGoogleRows } from "./providers/google.server";
import { AdProviderError, type DateRange } from "./types";
import { populated, type GoogleDraftInput } from "./google-drafts.model";

type TextAsset = { text: string };
type AdImageAsset = { asset: string };
type GoogleAd = {
  id: string;
  type?: string;
  finalUrls?: string[];
  responsiveSearchAd?: { headlines?: TextAsset[]; descriptions?: TextAsset[] };
  responsiveDisplayAd?: {
    headlines?: TextAsset[];
    descriptions?: TextAsset[];
    longHeadline?: TextAsset;
    marketingImages?: AdImageAsset[];
    squareMarketingImages?: AdImageAsset[];
  };
};
type Row = {
  adGroup: { id: string; name: string; status?: string };
  adGroupAd: {
    ad: GoogleAd;
    status?: string;
    primaryStatus?: string;
    policySummary?: { approvalStatus?: string };
  };
  metrics?: { impressions?: string; clicks?: string; costMicros?: string; conversions?: number };
};
type AssetRow = {
  assetGroup: { id: string; name: string; status?: string; finalUrls?: string[] };
  assetGroupAsset: { asset: string; fieldType: string; primaryStatus?: string };
  asset: { textAsset?: TextAsset };
};

const adFields =
  "ad_group.id, ad_group.name, ad_group.status, ad_group_ad.ad.id, ad_group_ad.ad.type, ad_group_ad.status, ad_group_ad.primary_status, ad_group_ad.policy_summary.approval_status, ad_group_ad.ad.final_urls, ad_group_ad.ad.responsive_search_ad.headlines, ad_group_ad.ad.responsive_search_ad.descriptions, ad_group_ad.ad.responsive_display_ad.headlines, ad_group_ad.ad.responsive_display_ad.descriptions, ad_group_ad.ad.responsive_display_ad.long_headline, ad_group_ad.ad.responsive_display_ad.marketing_images, ad_group_ad.ad.responsive_display_ad.square_marketing_images";
const assetFields =
  "asset_group.id, asset_group.name, asset_group.status, asset_group.final_urls, asset_group_asset.asset, asset_group_asset.field_type, asset_group_asset.primary_status, asset.text_asset.text";
const digits = /^\d{1,20}$/;

export async function getGoogleInventory(
  account: string,
  token: string,
  campaign: string,
  format: "SEARCH" | "DISPLAY" | "PERFORMANCE_MAX",
  range?: DateRange,
  financial = false,
) {
  if (!digits.test(campaign))
    throw new AdProviderError("invalid_link", "Campanha Google inválida.");
  const id = ` WHERE campaign.id = ${campaign}`;
  const period =
    range && /^\d{4}-\d{2}-\d{2}$/.test(range.since) && /^\d{4}-\d{2}-\d{2}$/.test(range.until)
      ? ` AND segments.date BETWEEN '${range.since}' AND '${range.until}'`
      : null;
  const metricFields =
    "metrics.impressions, metrics.clicks, metrics.conversions" +
    (financial ? ", metrics.cost_micros" : "");
  const present = (stats: Row["metrics"]) => ({
    impressions: stats ? (stats.impressions ?? "0") : null,
    clicks: stats ? (stats.clicks ?? "0") : null,
    conversions: stats ? String(stats.conversions ?? 0) : null,
    spend: stats && financial ? microsDecimal(stats.costMicros) : null,
  });
  if (format === "PERFORMANCE_MAX") {
    const rows = await searchGoogleRows<AssetRow>(
      account,
      "SELECT " +
        assetFields +
        " FROM asset_group_asset" +
        id +
        " AND asset_group.status != 'REMOVED'",
      token,
    );
    const brand = await searchGoogleRows<{ campaignAsset: { fieldType: string; asset: string } }>(
      account,
      "SELECT campaign_asset.field_type, campaign_asset.asset FROM campaign_asset" +
        id +
        " AND campaign_asset.field_type IN ('BUSINESS_NAME','LOGO') AND campaign_asset.status != 'REMOVED'",
      token,
    );
    const measurements = period
      ? await searchGoogleRows<{ assetGroup: { id: string }; metrics?: Row["metrics"] }>(
          account,
          `SELECT asset_group.id, ${metricFields} FROM asset_group` + id + period,
          token,
        )
      : [];
    const byGroup = new Map(measurements.map((row) => [row.assetGroup.id, row.metrics]));
    const groups = Array.from(
      new Map(rows.map((row) => [row.assetGroup.id, row.assetGroup])).values(),
    ).map((group) => ({
      ...group,
      performance: present(byGroup.get(group.id)),
      ads: [],
      assets: rows
        .filter((row) => row.assetGroup.id === group.id)
        .map((row) => ({
          field: row.assetGroupAsset.fieldType,
          resource: row.assetGroupAsset.asset,
          status: row.assetGroupAsset.primaryStatus,
          text: row.asset?.textAsset?.text,
        })),
    }));
    return { groups, brand: brand.map((row) => row.campaignAsset) };
  }
  const rows = await searchGoogleRows<Row>(
    account,
    "SELECT " +
      adFields +
      " FROM ad_group_ad" +
      id +
      " AND ad_group.status != 'REMOVED' AND ad_group_ad.status != 'REMOVED'",
    token,
  );
  let metrics = new Map<string, Row["metrics"]>();
  if (period) {
    const series = await searchGoogleRows<Row>(
      account,
      `SELECT ad_group.id, ad_group_ad.ad.id, ${metricFields} FROM ad_group_ad` + id + period,
      token,
    );
    metrics = new Map(
      series.map((row) => [`${row.adGroup.id}:${row.adGroupAd.ad.id}`, row.metrics]),
    );
  }
  const groups = Array.from(new Map(rows.map((row) => [row.adGroup.id, row.adGroup])).values()).map(
    (group) => ({
      ...group,
      performance: null,
      assets: [],
      ads: rows
        .filter((row) => row.adGroup.id === group.id)
        .map((row) => {
          const ad = row.adGroupAd.ad;
          const stats = metrics.get(`${row.adGroup.id}:${ad.id}`);
          return {
            id: ad.id,
            status: row.adGroupAd.status,
            delivery: row.adGroupAd.primaryStatus,
            policy: row.adGroupAd.policySummary?.approvalStatus,
            target: ad.finalUrls?.[0],
            headlines: (
              ad.responsiveSearchAd?.headlines ??
              ad.responsiveDisplayAd?.headlines ??
              []
            ).map((asset) => asset.text),
            descriptions: (
              ad.responsiveSearchAd?.descriptions ??
              ad.responsiveDisplayAd?.descriptions ??
              []
            ).map((asset) => asset.text),
            longHeadline: ad.responsiveDisplayAd?.longHeadline?.text,
            landscape: ad.responsiveDisplayAd?.marketingImages?.map((asset) => asset.asset) ?? [],
            square:
              ad.responsiveDisplayAd?.squareMarketingImages?.map((asset) => asset.asset) ?? [],
            ...present(stats),
          };
        }),
    }),
  );
  return { groups, brand: [] };
}

export type GoogleInventory = Awaited<ReturnType<typeof getGoogleInventory>>;

export function confirmsGoogleStructure(
  draft: GoogleDraftInput,
  inventory: GoogleInventory,
  expectedResources: Set<string>,
) {
  if (inventory.groups.length !== draft.groups.length) return false;
  const checkImages = (references: string[]) =>
    !expectedResources.size || references.every((id) => expectedResources.has(id));
  if (
    draft.format === "performance_max" &&
    (!inventory.brand.some((resource) => resource.fieldType === "BUSINESS_NAME") ||
      !inventory.brand.some((resource) => resource.fieldType === "LOGO") ||
      !checkImages(inventory.brand.map((resource) => resource.asset)))
  )
    return false;
  return draft.groups.every((group) => {
    const saved = inventory.groups.find((item) => item.name === group.name.trim());
    if (!saved || saved.status !== "PAUSED") return false;
    if (draft.format === "performance_max") {
      const creative = group.creatives[0];
      const count = (field: string) => saved.assets.filter((item) => item.field === field).length;
      return (
        count("HEADLINE") >= populated(creative.headlines).length &&
        count("DESCRIPTION") >= populated(creative.descriptions).length &&
        count("LONG_HEADLINE") >= 1 &&
        count("MARKETING_IMAGE") >=
          creative.media.filter((item) => item.role === "landscape").length &&
        count("SQUARE_MARKETING_IMAGE") >=
          creative.media.filter((item) => item.role === "square").length &&
        checkImages(saved.assets.map((asset) => asset.resource))
      );
    }
    return (
      saved.ads.length === group.creatives.length &&
      group.creatives.every((creative) =>
        saved.ads.some(
          (ad) =>
            ad.status === "PAUSED" &&
            ad.target === creative.finalUrl.trim() &&
            populated(creative.headlines).every((headline) => ad.headlines.includes(headline)) &&
            populated(creative.descriptions).every((description) =>
              ad.descriptions.includes(description),
            ) &&
            (draft.format === "search" ||
              (ad.longHeadline === creative.longHeadline.trim() &&
                ad.landscape.length >=
                  creative.media.filter((item) => item.role === "landscape").length &&
                ad.square.length >=
                  creative.media.filter((item) => item.role === "square").length &&
                checkImages([...ad.landscape, ...ad.square]))),
        ),
      )
    );
  });
}
