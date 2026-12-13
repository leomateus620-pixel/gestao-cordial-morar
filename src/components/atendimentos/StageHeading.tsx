import { Maximize2, Clock3 } from "lucide-react";
import { pipelineStageLabel, type PipelineStage } from "@/types/atendimento";
import { pipelineStageUi } from "./pipeline-ui";

export function StageIcon({ stage, size = 18 }: { stage: PipelineStage; size?: number }) {
  const { Icon, ink } = pipelineStageUi[stage];
  return (
    <span className="att-symbol" style={{ "--stage": ink } as React.CSSProperties} aria-hidden>
      <Icon size={size} strokeWidth={1.8} />
    </span>
  );
}
type Props = {
  stage: PipelineStage;
  count: number;
  overdue: number;
  missing: number;
  onExpand?: (stage: PipelineStage) => void;
  dropLabel?: string;
};
export function StageHeading({ stage, count, overdue, missing, onExpand, dropLabel }: Props) {
  const title = pipelineStageLabel(stage);
  return (
    <header className="att-heading">
      <StageIcon stage={stage} size={20} />
      <div>
        <h2 id={"stage-" + stage}>
          {title} <span>{count}</span>
        </h2>
        {dropLabel ? (
          <p className="att-destination">{dropLabel}</p>
        ) : (
          <p>
            {overdue > 0 && (
              <strong>
                <Clock3 size={13} />
                {overdue} em atraso
              </strong>
            )}
            {missing > 0 ? (
              <span>{missing} sem data</span>
            ) : (
              !overdue && <span>{count ? "Em dia" : "Etapa vazia"}</span>
            )}
          </p>
        )}
      </div>
      {onExpand && (
        <button
          type="button"
          title={"Expandir " + title}
          aria-label={"Expandir etapa " + title}
          onClick={() => onExpand(stage)}
        >
          <Maximize2 size={16} />
        </button>
      )}
    </header>
  );
}
