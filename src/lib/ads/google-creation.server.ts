import {
  googleAdsApiVersion,
  googleCustomerId,
  readBounded,
  searchGoogleRows,
} from "./providers/google.server";
import { AdProviderError } from "./types";
import { buildGoogleCreation } from "./google-creation.model";

export async function googleMutation(
  accountId: string,
  token: string,
  operations: ReturnType<typeof buildGoogleCreation>,
  validateOnly: boolean,
) {
  const body = JSON.stringify({
    mutateOperations: operations,
    partialFailure: false,
    validateOnly,
  });
  if (body.length > 12_000_000)
    throw new AdProviderError(
      "invalid_parameter",
      "As imagens excedem o tamanho de um envio. Use arquivos menores.",
    );
  let res: Response;
  try {
    res = await fetch(
      `https://googleads.googleapis.com/${googleAdsApiVersion()}/customers/${googleCustomerId(accountId)}/googleAds:mutate`,
      {
        method: "POST",
        redirect: "manual",
        signal: AbortSignal.timeout(25_000),
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body,
      },
    );
  } catch {
    throw new AdProviderError("outcome_uncertain", "O Google não confirmou o envio.");
  }
  const text = await readBounded(res);
  let json: {
    mutateOperationResponses?: Array<Record<string, { resourceName?: string }>>;
    error?: {
      details?: Array<{
        errors?: Array<{
          errorCode?: Record<string, string>;
          location?: { fieldPathElements?: Array<{ fieldName?: string; index?: number }> };
        }>;
      }>;
    };
  };
  try {
    json = JSON.parse(text);
  } catch {
    throw new AdProviderError("outcome_uncertain", "A resposta do Google não pôde ser confirmada.");
  }
  if (!res.ok) {
    const failure = json.error?.details?.find((detail) => detail.errors?.length)?.errors?.[0];
    const rawCode = Object.values(failure?.errorCode ?? {})[0];
    const code = rawCode && /^[A-Z0-9_]{2,100}$/.test(rawCode) ? rawCode : null;
    if (res.status === 401 || res.status === 403)
      throw new AdProviderError(
        "no_permission",
        "A conta ou o projeto Google Cloud precisa autorizar a criação de anúncios.",
      );
    if (res.status === 429)
      throw new AdProviderError(
        "rate_limited",
        "Limite de operações do Google Ads. Tente mais tarde.",
      );
    if (res.status === 400 && failure) {
      const fields = (failure.location?.fieldPathElements ?? [])
        .slice(1, 5)
        .map((field) => field.fieldName)
        .filter((name) => name && /^[a-zA-Z_]+$/.test(name))
        .join(".");
      throw new AdProviderError(
        "invalid_parameter",
        `O Google recusou o envio${code ? ` (${code})` : ""}${fields ? ` no campo ${fields}` : ""}.`,
      );
    }
    throw new AdProviderError(
      "outcome_uncertain",
      "O Google não confirmou o resultado da operação.",
    );
  }
  if (validateOnly) return [];
  const responses = json.mutateOperationResponses;
  if (!Array.isArray(responses) || responses.length !== operations.length)
    throw new AdProviderError("outcome_uncertain", "A resposta de criação veio incompleta.");
  return responses
    .map((item) => Object.values(item)[0]?.resourceName)
    .filter((name): name is string => Boolean(name));
}

type GoogleGeo = {
  geoTargetConstant: {
    id: string;
    name: string;
    canonicalName?: string;
    countryCode: string;
    targetType: string;
    status: string;
  };
};
const validRegion = (row: GoogleGeo["geoTargetConstant"]) =>
  row?.countryCode === "BR" &&
  row.status === "ENABLED" &&
  ["City", "State", "Region"].includes(row.targetType) &&
  /^\d{1,20}$/.test(row.id);

export async function googleRegions(query: string, token: string) {
  const version = googleAdsApiVersion();
  const response = await fetch(
    `https://googleads.googleapis.com/${version}/geoTargetConstants:suggest`,
    {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(12_000),
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        locale: "pt_BR",
        countryCode: "BR",
        locationNames: { names: [query] },
      }),
    },
  );
  if (!response.ok)
    throw new AdProviderError("provider_error", "O Google não retornou as localidades.");
  const data = JSON.parse(await readBounded(response)) as {
    geoTargetConstantSuggestions?: GoogleGeo[];
  };
  return (data.geoTargetConstantSuggestions ?? [])
    .map((r) => r.geoTargetConstant)
    .filter(validRegion)
    .slice(0, 25)
    .map((r) => ({ id: r.id, name: r.canonicalName || r.name }));
}

export async function validateGoogleRegions(accountId: string, token: string, ids: string[]) {
  if (!ids.length) return;
  if (ids.some((id) => !/^\d{1,20}$/.test(id)))
    throw new AdProviderError("invalid_parameter", "Localidade inválida.");
  const rows = await searchGoogleRows<GoogleGeo>(
    accountId,
    `SELECT geo_target_constant.id, geo_target_constant.country_code, geo_target_constant.target_type, geo_target_constant.status FROM geo_target_constant WHERE geo_target_constant.id IN (${ids.join(",")})`,
    token,
  );
  const valid = new Set(
    rows
      .map((r) => r.geoTargetConstant)
      .filter(validRegion)
      .map((row) => row.id),
  );
  if (ids.some((id) => !valid.has(id)))
    throw new AdProviderError(
      "invalid_parameter",
      "Uma localidade não está disponível para segmentação no Brasil.",
    );
}

type GoogleImageRow = {
  asset: {
    id: string;
    name?: string;
    imageAsset?: { fullSize?: { url?: string; widthPixels?: string; heightPixels?: string } };
  };
};
export async function googleImages(accountId: string, token: string, ids?: string[]) {
  if (ids?.some((id) => !/^\d{1,20}$/.test(id)))
    throw new AdProviderError("invalid_parameter", "Imagem inválida.");
  if (ids?.length === 0) return [];
  const rows = await searchGoogleRows<GoogleImageRow>(
    accountId,
    "SELECT asset.id, asset.name, asset.image_asset.full_size.url, asset.image_asset.full_size.width_pixels, asset.image_asset.full_size.height_pixels FROM asset WHERE asset.type = 'IMAGE'" +
      (ids ? ` AND asset.id IN (${ids.join(",")})` : " ORDER BY asset.id DESC LIMIT 60"),
    token,
  );
  return rows.flatMap(({ asset }) => {
    const image = asset.imageAsset?.fullSize;
    if (!/^\d{1,20}$/.test(asset.id) || !image?.widthPixels || !image.heightPixels) return [];
    let url: string | null = null;
    try {
      const parsed = new URL(image.url ?? "");
      if (
        parsed.protocol === "https:" &&
        !parsed.username &&
        !parsed.password &&
        !parsed.port &&
        /(^|\.)(gstatic\.com|googleusercontent\.com)$/.test(parsed.hostname)
      )
        url = parsed.origin + parsed.pathname;
    } catch {
      /* Google can omit the preview for an otherwise usable asset. */
    }
    return [
      {
        id: asset.id,
        label: asset.name?.slice(0, 120) || `Imagem ${asset.id}`,
        width: Number(image.widthPixels),
        height: Number(image.heightPixels),
        url,
      },
    ];
  });
}

export async function requireGoogleLeadGoal(accountId: string, token: string) {
  const rows = await searchGoogleRows<{ customerConversionGoal: { biddable?: boolean } }>(
    accountId,
    "SELECT customer_conversion_goal.biddable FROM customer_conversion_goal WHERE customer_conversion_goal.biddable = TRUE AND customer_conversion_goal.category IN ('SUBMIT_LEAD_FORM','PHONE_CALL_LEAD','MESSAGE_LEAD','REQUEST_QUOTE','BOOK_APPOINTMENT','CONTACT','IMPORTED_LEAD','QUALIFIED_LEAD','CONVERTED_LEAD')",
    token,
  );
  if (!rows.some((row) => row.customerConversionGoal?.biddable === true))
    throw new AdProviderError(
      "invalid_parameter",
      "Configure uma meta de conversão de leads nas metas padrão da conta Google para usar Performance Max.",
    );
}
