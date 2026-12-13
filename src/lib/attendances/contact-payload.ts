import { z } from "zod";
import {
  normalizeFonteProspeccao,
  statusToPipelineStage,
  type AtendimentoCreateInput,
} from "../../types/atendimento";
import { linkedPropertyChangesSchema } from "./linked-property-selection";
import { contactHint, type IntakeCommand } from "./contact";

const orNull = (v?: string) => v?.trim() || null;
const num = (v?: number) => v ?? null;
function initialFields(input: AtendimentoCreateInput) {
  return {
    ...contactHint(input),
    contato_preferencial: input.contatoPreferencial,
    origem: input.origem,
    fonte_prospeccao: normalizeFonteProspeccao(input.fonteProspeccao) ?? null,
    finalidade: input.finalidade,
    tipo_imovel: input.tipoImovel,
    dormitorios: orNull(input.dormitorios),
    bairro_interesse: orNull(input.bairroInteresse),
    orcamento_min: num(input.orcamentoMin),
    orcamento_max: num(input.orcamentoMax),
    prioridade: input.prioridade,
    status: input.status,
    pipeline_stage: input.pipelineStage ?? statusToPipelineStage(input.status),
    proximo_retorno: input.proximoRetorno ? new Date(input.proximoRetorno).toISOString() : null,
    proximo_passo: orNull(input.proximoPasso),
    observacoes: orNull(input.observacoes),
    historico_inicial: orNull(input.historicoInicial),
    motivo_perda: input.status === "perdido" ? orNull(input.motivoPerda) : null,
    interesse_descricao: orNull(input.interesseDescricao),
  };
}

export function contactPayload({ input, submission }: IntakeCommand) {
  const changes = input.imoveisVinculados
    ? linkedPropertyChangesSchema.parse(input.imoveisVinculados)
    : null;
  if (changes?.secondaryOnly || changes?.version || changes?.expected.length)
    throw new Error("Confira os imóveis de interesse.");
  const ids = changes
    ? changes.order.map((item) => {
        if (!("propertyId" in item)) throw new Error("Escolha os imóveis pelo catálogo.");
        return item.propertyId;
      })
    : input.imovelId
      ? [z.uuid().parse(input.imovelId)]
      : [];
  return {
    p_fields: submission.intent === "register" ? contactHint(input) : initialFields(input),
    p_interests: ids,
    p_submission: submission,
  };
}
