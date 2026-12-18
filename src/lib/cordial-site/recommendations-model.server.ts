import { z } from "zod";
import { readBoundedBody } from "../public-property-bot/transport";
import { reasons, type rankCandidates, type ResolvedIntent } from "./recommendations-engine";

type Candidates = ReturnType<typeof rankCandidates>;

const tool = "order_properties";

function orderSchema(size: number) {
  return z.strictObject({
    order: z
      .array(
        z.strictObject({
          id: z.int().min(1).max(size),
          reason: z.enum(reasons),
        }),
      )
      .length(size),
  });
}

/** Slot numbers exist only for this call. Do not disclose IDs, amounts, locations, labels,
 * visit identifiers, or anything typed by a visitor to the model. */
export function rankingInput(candidates: Candidates, { profile, evidence }: ResolvedIntent) {
  const kinds = evidence.map((e) => e.kind);
  return {
    purpose: profile.filters.finalidade,
    inferredBudget: profile.inferredBudget,
    signals: {
      favorites: kinds.filter((k) => k === "favorite").length,
      details: kinds.filter((k) => k === "detail").length,
      views: kinds.filter((k) => k === "view").length,
    },
    candidates: candidates.map(
      ({ facts, novel, bedrooms, parking, priceDistance, areaDistance, score }, index) => ({
        id: index + 1,
        facts,
        novel,
        bedrooms,
        parking,
        priceDistance,
        areaDistance,
        scoreGap: Math.round(candidates[0].score - score),
      }),
    ),
  };
}

export function validateRanking(result: unknown, candidates: Candidates) {
  const { order } = orderSchema(candidates.length).parse(result);
  if (new Set(order.map((entry) => entry.id)).size !== candidates.length)
    throw new Error("Duplicate");
  return order.map(({ id, reason }) => {
    const candidate = candidates[id - 1];
    if (!candidate.facts.includes(reason)) throw new Error("Unsupported reason");
    return candidate.id;
  });
}

export function recommendationKey() {
  return process.env.PUBLIC_BOT_AI_KEY || process.env.LOVABLE_API_KEY;
}

/** Same Lovable gateway, server credential and model as public-property-bot/provider.server.
 * The bot's interpreter accepts free text. Here the only tool is a
 * closed permutation of the prefiltered slots, never a search or an action. */
export async function modelOrder(
  key: string,
  candidates: Candidates,
  resolved: ResolvedIntent,
  signal: AbortSignal,
) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(2500)]);
  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    signal: deadline,
    redirect: "error",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.PUBLIC_BOT_AI_MODEL || "google/gemini-3.1-flash-lite",
      stream: false,
      temperature: 0,
      max_tokens: 400,
      messages: [
        {
          role: "system",
          content:
            "Ordene imóveis elegíveis por afinidade. Use os sinais agregados de interesse. Para favoritos e fichas, priorize atributos coincidentes em facts. Com visualizações, priorize opções ainda não vistas (novel). Prefira menores distâncias percentuais ao valor e à área de interesse quando disponíveis. Respeite a afinidade indicada por scoreGap. Retorne cada id uma única vez com um motivo presente em facts do próprio id.",
        },
        { role: "user", content: JSON.stringify(rankingInput(candidates, resolved)) },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: tool,
            description: "Reordenar somente os imóveis elegíveis, sem criar fatos.",
            parameters: z.toJSONSchema(orderSchema(candidates.length)),
          },
        },
      ],
      tool_choice: { type: "function", function: { name: tool } },
      parallel_tool_calls: false,
    }),
  });
  if (!response.ok) throw new Error("Gateway unavailable");
  const bytes = await readBoundedBody({ body: response.body, signal: deadline }, 16000);
  const choices = JSON.parse(new TextDecoder().decode(bytes)).choices;
  const calls = choices?.[0]?.message?.tool_calls;
  if (
    !Array.isArray(choices) ||
    choices.length !== 1 ||
    !Array.isArray(calls) ||
    calls.length !== 1 ||
    calls[0].function?.name !== tool
  )
    throw new Error("Unexpected ranking");
  return validateRanking(JSON.parse(calls[0].function.arguments), candidates);
}
