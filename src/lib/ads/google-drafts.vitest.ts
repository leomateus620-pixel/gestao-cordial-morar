import { afterEach, describe, expect, it, vi } from "vitest";
import {
  amountMicros,
  initialGoogleDraft,
  googleDraftProblems,
  googleImageFits,
  type GoogleDraftInput,
} from "./google-drafts.model";
import { buildGoogleCreation } from "./google-creation.model";
import { googleProvider } from "./providers/google.server";
import { googleMutation } from "./google-creation.server";

const customer = "1234567890";
const command = "c7cf641b-a4a0-41f7-99ba-8089d8f79779";
const draftFor = (format: GoogleDraftInput["format"]): GoogleDraftInput => ({
  ...initialGoogleDraft(),
  format,
  name: "Moradia residencial",
  dailyBudget: "80,25",
  maxCpc: "2,00",
  startDate: "2027-02-01",
  businessName: "Imóveis teste",
  noEUPoliticalAdvertising: true,
  logo: { role: "logo", ref: "asset:45", label: "Marca" },
  groups: [
    {
      name: "Imóveis residenciais",
      keywords: [{ text: "casas em Santa Rosa", match: "PHRASE" }],
      creatives: [
        {
          finalUrl: "https://example.test/imoveis",
          headlines: ["Casas em Santa Rosa", "Agende uma visita", "Conheça os imóveis"],
          descriptions: [
            "Encontre imóveis residenciais em Santa Rosa.",
            "Consulte disponibilidade e agende sua visita.",
          ],
          longHeadline: "Conheça os imóveis residenciais em Santa Rosa",
          media: [
            { role: "landscape", ref: "asset:23", label: "Fachada" },
            { role: "square", ref: "asset:24", label: "Sala" },
          ],
        },
      ],
    },
  ],
});
const images = new Map(
  ["23", "24", "45"].map((id) => [
    `asset:${id}`,
    { resource: `customers/${customer}/assets/${id}` },
  ]),
);

afterEach(() => vi.unstubAllGlobals());

describe("complete Google creation contract", () => {
  it("validates creative formats, money and images without float rounding", () => {
    expect(amountMicros("80,25")).toBe("80250000");
    expect(amountMicros("1,001")).toBeNull();
    expect(googleImageFits("landscape", 600, 314)).toBe(true);
    expect(googleImageFits("square", 600, 314)).toBe(false);
    const draft = draftFor("display");
    draft.groups[0].creatives[0].media = [];
    expect(googleDraftProblems(draft)).toContainEqual({
      step: 3,
      path: "groups.0.0.landscape",
      message: "Grupo 1, criativo 1: adicione título longo e imagens horizontal e quadrada.",
    });
  });
  it.each(["search", "display", "performance_max"] as const)(
    "builds %s in a paused campaign with related resources",
    (format) => {
      const draft = draftFor(format);
      expect(googleDraftProblems(draft)).toEqual([]);
      const operations = buildGoogleCreation(draft, customer, command, images);
      expect(
        operations.find((item) => item.campaignOperation)?.campaignOperation.create.status,
      ).toBe("PAUSED");
      expect(
        operations.find((item) => item.campaignBudgetOperation)?.campaignBudgetOperation.create
          .amountMicros,
      ).toBe("80250000");
      if (format === "search") {
        expect(
          operations.find((item) => item.adGroupCriterionOperation)?.adGroupCriterionOperation
            .create.keyword,
        ).toEqual({ matchType: "PHRASE", text: "casas em Santa Rosa" });
        expect(JSON.stringify(operations)).toContain("responsiveSearchAd");
        expect(JSON.stringify(operations)).not.toContain("languageConstants");
      } else if (format === "display") {
        expect(JSON.stringify(operations)).toContain("responsiveDisplayAd");
        expect(JSON.stringify(operations)).toContain(`customers/${customer}/assets/23`);
      } else {
        expect(operations.filter((item) => item.campaignAssetOperation)).toHaveLength(2);
        expect(operations.filter((item) => item.assetGroupAssetOperation)).toHaveLength(8);
        const start = operations.findIndex((item) => item.assetGroupOperation);
        expect(operations.slice(start + 1).every((item) => item.assetGroupAssetOperation)).toBe(
          true,
        );
      }
    },
  );
  it("preserves the provider's native status and format when confirming one campaign", async () => {
    const send = vi.fn().mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            results: [
              {
                campaign: {
                  id: "702",
                  name: "Campanha pausada",
                  status: "PAUSED",
                  primaryStatus: "PAUSED",
                  advertisingChannelType: "DISPLAY",
                  startDateTime: "2027-02-01 00:00:00",
                },
              },
            ],
          }),
        ),
    );
    vi.stubGlobal("fetch", send);
    await expect(
      googleProvider.getCampaign(customer, "702", "synthetic-token"),
    ).resolves.toMatchObject({
      id: "702",
      accountId: customer,
      status: "Pausada",
      nativeStatus: "PAUSED",
      channelType: "DISPLAY",
      startDate: "2027-02-01",
    });
    await expect(
      googleProvider.getCampaign(customer, "703", "synthetic-token"),
    ).rejects.toMatchObject({ code: "no_permission" });
  });

  it("uses the official atomic validate-only operation and does not retry ambiguous transport", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}"))
      .mockRejectedValueOnce(new Error("timeout"));
    vi.stubGlobal("fetch", send);
    const ops = buildGoogleCreation(draftFor("search"), customer, command, images);
    await expect(googleMutation(customer, "synthetic-token", ops, true)).resolves.toEqual([]);
    expect(JSON.parse(send.mock.calls[0][1].body)).toMatchObject({
      validateOnly: true,
      partialFailure: false,
    });
    await expect(googleMutation(customer, "synthetic-token", ops, false)).rejects.toMatchObject({
      code: "outcome_uncertain",
    });
    expect(send).toHaveBeenCalledTimes(2);
  });
});
