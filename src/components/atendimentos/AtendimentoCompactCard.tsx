import { AtendimentoCard } from "./AtendimentoCard";
import type { Atendimento, PipelineStage } from "@/types/atendimento";
export type AtendimentoCardDensity = "compacta" | "confortavel";

type Props = {
  atendimento: Atendimento;
  density?: AtendimentoCardDensity;
  onOpen: (atendimento: Atendimento) => void;
  onStageChange: (id: string, stage: PipelineStage) => Promise<void> | void;
  onQuickScheduleReturn?: (atendimento: Atendimento) => void;
  isOriginActive?: boolean;
  showConfirmBeam?: boolean;
  onConfirmBeamEnd?: () => void;
};

/** A mesma ação e a mesma política de leitura em todas as densidades. */
export function AtendimentoCompactCard({ density = "compacta", ...props }: Props) {
  return <AtendimentoCard {...props} compact={density === "compacta"} />;
}
