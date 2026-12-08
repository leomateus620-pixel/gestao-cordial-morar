import {
  amountMicros,
  populated,
  type GoogleDraftInput,
  type GoogleDraftMedia,
} from "./google-drafts.model";

type Operation = Record<string, { create: Record<string, unknown> }>;
export type ResolvedGoogleImage = { resource?: string; data?: string };

export const googleExternalName = (name: string, command: string) =>
  `${name.trim()} [GC-${command}]`;

export function buildGoogleCreation(
  draft: GoogleDraftInput,
  customerId: string,
  command: string,
  media: ReadonlyMap<string, ResolvedGoogleImage>,
) {
  const operations: Operation[] = [];
  const root = `customers/${customerId}`;
  let id = 0;
  const resource = (kind: string) => `${root}/${kind}/${--id}`;
  const add = (kind: string, fields: Record<string, unknown>) =>
    operations.push({ [kind + "Operation"]: { create: fields } });
  const generateAsset = (fields: Record<string, unknown>) => {
    const resourceName = resource("assets");
    add("asset", { resourceName, ...fields });
    return resourceName;
  };
  const images = new Map<string, string>();
  const imagesFor = (image: GoogleDraftMedia) => {
    const existing = images.get(image.ref);
    if (existing) return existing;
    const item = media.get(image.ref);
    if (!item?.resource && !item?.data) throw new Error("Imagem não confirmada.");
    const asset = item.resource ?? generateAsset({ imageAsset: { data: item.data } });
    images.set(image.ref, asset);
    return asset;
  };

  const pmax = draft.format === "performance_max";
  const search = draft.format === "search";
  const budget = resource("campaignBudgets");
  const campaign = resource("campaigns");
  const name = googleExternalName(draft.name, command);
  const brandName = pmax ? generateAsset({ textAsset: { text: draft.businessName.trim() } }) : null;
  const brandLogo = pmax && draft.logo ? imagesFor(draft.logo) : null;
  add("campaignBudget", {
    resourceName: budget,
    name,
    amountMicros: amountMicros(draft.dailyBudget),
    explicitlyShared: false,
    deliveryMethod: "STANDARD",
  });
  add("campaign", {
    resourceName: campaign,
    name,
    status: "PAUSED",
    campaignBudget: budget,
    advertisingChannelType: pmax ? "PERFORMANCE_MAX" : search ? "SEARCH" : "DISPLAY",
    containsEuPoliticalAdvertising: "DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING",
    startDateTime: `${draft.startDate} 00:00:00`,
    ...(draft.endDate ? { endDateTime: `${draft.endDate} 23:59:59` } : {}),
    ...(pmax
      ? {
          maximizeConversions: {},
          brandGuidelinesEnabled: true,
          assetAutomationSettings: [
            {
              assetAutomationType: "FINAL_URL_EXPANSION_TEXT_ASSET_AUTOMATION",
              assetAutomationStatus: "OPTED_OUT",
            },
          ],
        }
      : { manualCpc: {} }),
    ...(search
      ? {
          networkSettings: {
            targetGoogleSearch: true,
            targetSearchNetwork: false,
            targetContentNetwork: false,
            targetPartnerSearchNetwork: false,
          },
        }
      : {}),
    geoTargetTypeSetting: { positiveGeoTargetType: "PRESENCE" },
  });
  if (pmax && brandName && brandLogo) {
    add("campaignAsset", { campaign, asset: brandName, fieldType: "BUSINESS_NAME" });
    add("campaignAsset", { campaign, asset: brandLogo, fieldType: "LOGO" });
  }
  const regionIds = draft.regions.length ? draft.regions.map((region) => region.id) : ["2076"];
  for (const location of new Set(regionIds))
    add("campaignCriterion", {
      campaign,
      location: { geoTargetConstant: `geoTargetConstants/${location}` },
    });
  if (!search)
    add("campaignCriterion", {
      campaign,
      language: { languageConstant: "languageConstants/1014" },
    });

  const assetsAs = (
    ad: GoogleDraftInput["groups"][number]["creatives"][number],
    role: "landscape" | "square",
  ) =>
    ad.media.filter((image) => image.role === role).map((image) => ({ asset: imagesFor(image) }));
  const texts = (values: string[]) => populated(values).map((text) => ({ text }));
  for (const group of draft.groups) {
    if (pmax) {
      const assetGroup = resource("assetGroups");
      const ad = group.creatives[0];
      const links = [
        ...populated(ad.headlines).map((text) => ({
          asset: generateAsset({ textAsset: { text } }),
          fieldType: "HEADLINE",
        })),
        {
          asset: generateAsset({ textAsset: { text: ad.longHeadline.trim() } }),
          fieldType: "LONG_HEADLINE",
        },
        ...populated(ad.descriptions).map((text) => ({
          asset: generateAsset({ textAsset: { text } }),
          fieldType: "DESCRIPTION",
        })),
        ...assetsAs(ad, "landscape").map((item) => ({ ...item, fieldType: "MARKETING_IMAGE" })),
        ...assetsAs(ad, "square").map((item) => ({ ...item, fieldType: "SQUARE_MARKETING_IMAGE" })),
      ];
      add("assetGroup", {
        resourceName: assetGroup,
        name: group.name.trim(),
        campaign,
        status: "PAUSED",
        finalUrls: [ad.finalUrl.trim()],
      });
      for (const link of links) add("assetGroupAsset", { assetGroup, ...link });
      continue;
    }
    const adGroup = resource("adGroups");
    add("adGroup", {
      resourceName: adGroup,
      campaign,
      name: group.name.trim(),
      status: "PAUSED",
      type: search ? "SEARCH_STANDARD" : "DISPLAY_STANDARD",
      cpcBidMicros: amountMicros(draft.maxCpc),
    });
    if (search) {
      const keywords = group.keywords.filter((keyword) => keyword.text.trim());
      for (const keyword of keywords)
        add("adGroupCriterion", {
          adGroup,
          status: "ENABLED",
          keyword: { text: keyword.text.trim(), matchType: keyword.match },
        });
    }
    for (const creative of group.creatives) {
      const common = {
        headlines: texts(creative.headlines),
        descriptions: texts(creative.descriptions),
      };
      const ad = search
        ? { responsiveSearchAd: common }
        : {
            responsiveDisplayAd: {
              ...common,
              businessName: draft.businessName.trim(),
              longHeadline: { text: creative.longHeadline.trim() },
              marketingImages: assetsAs(creative, "landscape"),
              squareMarketingImages: assetsAs(creative, "square"),
            },
          };
      add("adGroupAd", {
        adGroup,
        status: "PAUSED",
        ad: { finalUrls: [creative.finalUrl.trim()], ...ad },
      });
    }
  }
  return operations;
}
