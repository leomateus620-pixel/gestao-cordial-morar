import { z } from "zod";

const model = {
  pintura: [
    "Pintura",
    "As paredes internas apresentam pintura branca em bom estado de conservação. O teto e o gesso apresentam pintura uniforme, sem manchas aparentes.",
  ],
  fechaduras: [
    "Trincos e fechaduras",
    "As portas abrem e fecham normalmente. Os trincos e as fechaduras estão em bom estado de conservação e as chaves foram entregues.",
  ],
  eletrica: [
    "Parte elétrica",
    "A rede elétrica aparenta estar em bom estado de conservação. Tomadas, interruptores e pontos de iluminação estão instalados, sem avarias visíveis.",
  ],
  hidraulica: [
    "Parte hidráulica",
    "As torneiras, os registros e as instalações hidráulicas aparentam estar em bom estado, sem vazamentos visíveis. Os ralos estão limpos e aparentemente desobstruídos.",
  ],
  pisos: [
    "Pisos e azulejos",
    "Os pisos e os revestimentos da cozinha, da lavanderia e dos banheiros estão em bom estado de conservação, sem trincas ou rachaduras aparentes.",
  ],
  janelas: [
    "Vidraças e janelas",
    "As janelas abrem e fecham normalmente. Os vidros estão íntegros e limpos, sem trincas ou rachaduras aparentes.",
  ],
} as const;
const legacyKeys = Object.keys(model) as (keyof typeof model)[];
export const MAX_REPORT_TOPICS = 40;
export const REPORT_TEXT_LIMIT = 4000;
export const REPORT_TITLE_LIMIT = 120;
const topicSchema = z.object({
  body: z.string().max(REPORT_TEXT_LIMIT),
  title: z.string().max(REPORT_TITLE_LIMIT),
  observation: z.string().max(REPORT_TEXT_LIMIT),
});
export const reportSchema = z.union([
  z.object({ topics: z.array(topicSchema).max(MAX_REPORT_TOPICS) }).strict(),
  z.partialRecord(z.enum(legacyKeys), z.string().max(2000)),
]);
export type ReportTopic = z.infer<typeof topicSchema>;
export type ReportData = z.infer<typeof reportSchema>;

export function defaultReport(): { topics: ReportTopic[] } {
  return {
    topics: legacyKeys.map((k) => ({
      body: model[k][1],
      title: model[k][0],
      observation: "",
    })),
  };
}

// Um relatório vazio salvo é intencional. Nunca repor tópicos removidos nem
// acrescentar constatações a um laudo anterior à adoção do modelo.
export function reportTopics(data?: ReportData): ReportTopic[] {
  if (!data) return [];
  if ("topics" in data) return data.topics;
  return legacyKeys.flatMap((k) =>
    data[k]?.trim() ? [{ body: data[k], title: model[k][0], observation: "" }] : [],
  );
}

export function reportProblem(topics: ReportTopic[]) {
  const index = topics.findIndex((t) => !t.title.trim() || !t.body.trim());
  return index < 0
    ? null
    : `Dados → Relatório do imóvel — complete o título e a descrição do tópico ${index + 1} ou remova-o.`;
}
