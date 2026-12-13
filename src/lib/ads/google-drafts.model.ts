import { z } from "zod";

export const googleCampaignFormats = {
  search: "Pesquisa responsiva",
  display: "Display responsivo",
  performance_max: "Performance Max",
} as const;
export type GoogleCampaignFormat = keyof typeof googleCampaignFormats;
export const googleAssetRoles = {
  landscape: "Imagem horizontal",
  square: "Imagem quadrada",
  logo: "Logotipo quadrado",
} as const;
export type GoogleAssetRole = keyof typeof googleAssetRoles;

const assetRole = z.enum(["landscape", "square", "logo"]);
const media = z
  .object({
    role: assetRole,
    ref: z.string().regex(/^(?:asset:[0-9]{1,20}|upload:[0-9a-f-]{36}\.(?:jpg|png))$/i),
    label: z.string().max(120),
  })
  .strict();

const creative = z
  .object({
    finalUrl: z.string().max(1500),
    headlines: z.array(z.string().max(30)).max(15),
    longHeadline: z.string().max(90),
    descriptions: z.array(z.string().max(90)).max(5),
    media: z.array(media).max(16),
  })
  .strict();

const group = z
  .object({
    name: z.string().max(100),
    keywords: z
      .array(
        z
          .object({
            text: z.string().max(80),
            match: z.enum(["EXACT", "PHRASE", "BROAD"]),
          })
          .strict(),
      )
      .max(30),
    creatives: z.array(creative).min(1).max(4),
  })
  .strict();

export const googleDraftSchema = z
  .object({
    name: z.string().max(110),
    format: z.enum(["search", "display", "performance_max"]),
    dailyBudget: z.string().max(24),
    maxCpc: z.string().max(24),
    startDate: z.string().max(10),
    endDate: z.string().max(10),
    businessName: z.string().max(25),
    logo: media.refine((item) => item.role === "logo").optional(),
    regions: z
      .array(z.object({ id: z.string().regex(/^\d{1,20}$/), name: z.string().max(160) }).strict())
      .max(12),
    groups: z.array(group).min(1).max(6),
    noEUPoliticalAdvertising: z.boolean(),
  })
  .strict();

export type GoogleDraftInput = z.infer<typeof googleDraftSchema>;
export type GoogleCreative = z.infer<typeof creative>;
export type GoogleDraftMedia = z.infer<typeof media>;
export type GoogleAdGroup = z.infer<typeof group>;
export type GoogleDraftScope = {
  connectionId: string;
  agency: "cordial" | "morar";
  accountId: string;
};
export type GoogleCommandState = "sending" | "uncertain" | "rejected" | "confirmed" | "linked";
export type GoogleStoredDraft = {
  id: string;
  revision: number;
  connection_id: string;
  account_id: string;
  imobiliaria: GoogleDraftScope["agency"];
  payload: GoogleDraftInput;
  updated_at: string;
  command: {
    id: string;
    state: GoogleCommandState;
    local_campaign_id: string | null;
    external_campaign_id: string | null;
  } | null;
};

export const emptyGoogleCreative = (): GoogleCreative => ({
  finalUrl: "",
  headlines: ["", "", ""],
  longHeadline: "",
  descriptions: ["", ""],
  media: [],
});
export const emptyGoogleGroup = (): GoogleAdGroup => ({
  name: "",
  keywords: [{ text: "", match: "PHRASE" }],
  creatives: [emptyGoogleCreative()],
});
export const initialGoogleDraft = (): GoogleDraftInput => ({
  name: "",
  format: "search",
  dailyBudget: "",
  maxCpc: "",
  startDate: "",
  endDate: "",
  businessName: "",
  regions: [],
  groups: [emptyGoogleGroup()],
  noEUPoliticalAdvertising: false,
});

export function amountMicros(value: string) {
  const input = value.trim();
  if (!/^\d{1,8}(?:[.,]\d{1,2})?$/.test(input)) return null;
  const [major, minor = ""] = input.replace(",", ".").split(".");
  const result = BigInt(major) * 1_000_000n + BigInt(minor.padEnd(2, "0")) * 10_000n;
  return result > 0n ? result.toString() : null;
}

function isDate(value: string) {
  const date = new Date(value + "T12:00:00Z");
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(date.valueOf()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function httpsUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      !["access_token", "client_secret", "appsecret_proof"].some((name) =>
        url.searchParams.has(name),
      )
    );
  } catch {
    return false;
  }
}

export const populated = (values: string[]) => values.map((value) => value.trim()).filter(Boolean);

export function googleDraftProblems(draft: GoogleDraftInput) {
  const problems: Array<{ step: number; message: string; path: string }> = [];
  const add = (step: number, path: string, message: string) =>
    problems.push({ step, path, message });
  if (draft.name.trim().length < 3) add(0, "name", "Informe o nome da campanha.");
  if (!amountMicros(draft.dailyBudget)) add(2, "dailyBudget", "Informe o orçamento diário.");
  if (draft.format !== "performance_max" && !amountMicros(draft.maxCpc))
    add(2, "maxCpc", "Informe o lance máximo por clique.");
  if (
    !isDate(draft.startDate) ||
    (draft.endDate && (!isDate(draft.endDate) || draft.endDate < draft.startDate))
  )
    add(
      2,
      isDate(draft.startDate) ? "endDate" : "startDate",
      "Informe uma data inicial e confira o término.",
    );
  if (draft.format !== "search" && !draft.businessName.trim())
    add(3, "businessName", "Informe o nome da empresa.");
  if (draft.format === "performance_max" && !draft.logo)
    add(3, "logo", "Escolha um logotipo quadrado.");
  const groupNames = new Set<string>();
  for (const [groupIndex, group] of draft.groups.entries()) {
    const label = `Grupo ${groupIndex + 1}`;
    const prefix = `groups.${groupIndex}`;
    const name = group.name.trim().toLocaleLowerCase("pt-BR");
    if (!name || groupNames.has(name)) add(3, prefix + ".name", `${label}: use um nome próprio.`);
    groupNames.add(name);
    if (draft.format === "search" && !group.keywords.some((keyword) => keyword.text.trim()))
      add(3, prefix + ".keyword", `${label}: informe uma palavra-chave.`);
    if (draft.format === "performance_max" && group.creatives.length !== 1)
      add(3, prefix + ".name", `${label}: reúna os criativos em um grupo de recursos.`);
    for (const [index, ad] of group.creatives.entries()) {
      const item = `${label}, criativo ${index + 1}`;
      const creativePrefix = prefix + "." + index + ".";
      if (!httpsUrl(ad.finalUrl.trim()))
        add(3, creativePrefix + "finalUrl", `${item}: informe o destino HTTPS.`);
      const headlines = populated(ad.headlines);
      const descriptions = populated(ad.descriptions);
      const search = draft.format === "search";
      const display = draft.format === "display";
      if (headlines.length < (display ? 1 : 3) || headlines.length > (search ? 15 : 5))
        add(
          3,
          creativePrefix + "headlines",
          `${item}: preencha a quantidade de títulos do formato.`,
        );
      if (descriptions.length < (display ? 1 : 2) || descriptions.length > (search ? 4 : 5))
        add(
          3,
          creativePrefix + "descriptions",
          `${item}: preencha a quantidade de descrições do formato.`,
        );
      if (
        !search &&
        (!ad.longHeadline.trim() ||
          !ad.media.some((m) => m.role === "landscape") ||
          !ad.media.some((m) => m.role === "square"))
      )
        add(
          3,
          creativePrefix +
            (!ad.longHeadline.trim()
              ? "longHeadline"
              : !ad.media.some((m) => m.role === "landscape")
                ? "landscape"
                : "square"),
          `${item}: adicione título longo e imagens horizontal e quadrada.`,
        );
      if (ad.media.length > 15 || ad.media.some((m) => m.role === "logo"))
        add(3, creativePrefix + "landscape", `${item}: selecione até 15 imagens de campanha.`);
    }
  }
  if (!draft.noEUPoliticalAdvertising)
    add(
      4,
      "noEUPoliticalAdvertising",
      "Confirme a declaração sobre publicidade política na União Europeia.",
    );
  return problems;
}

export function googleImageFits(role: GoogleAssetRole, width: number, height: number) {
  if (role === "landscape")
    return width >= 600 && height >= 314 && Math.abs(width / height / 1.91 - 1) <= 0.01;
  return width >= (role === "logo" ? 128 : 300) && width === height;
}
