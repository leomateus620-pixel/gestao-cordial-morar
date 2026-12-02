import { Camera, DoorOpen, Images, Keyboard, ListChecks, Mic, Square } from "lucide-react";
import { useEffect, useState } from "react";
import "./field-capture.css";

export type VoiceCaptureState =
  | { phase: "permission" | "saving"; destination: string }
  | { phase: "recording"; destination: string; startedAt: number; level: () => number };

type ActiveCapture = Extract<VoiceCaptureState, { phase: "recording" }>;
type VoiceBeam = (typeof import("voice-glow"))["VoiceBeam"];
const voicePalette = {
  cordial: ["#a6f0ff", "#54c8e6", "#358bc6", "#60c9be", "#8ee6ec", "#498ba8", "#70bed3"],
  morar: ["#ffdfa4", "#ffa75f", "#e47645", "#f5bf73", "#fb9476", "#dc7147", "#ffc674"],
};
function RecordingFeedback({
  capture,
  agency,
}: {
  capture: ActiveCapture;
  agency: "cordial" | "morar";
}) {
  const [seconds, setSeconds] = useState(0);
  const [Beam, setBeam] = useState<VoiceBeam | null>(null);
  useEffect(() => {
    const read = () => setSeconds(Math.max(0, Math.floor((Date.now() - capture.startedAt) / 1000)));
    read();
    const timer = window.setInterval(read, 500);
    return () => clearInterval(timer);
  }, [capture.startedAt]);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let mounted = true;
    const sync = () => {
      if (motion.matches) {
        setBeam(null);
        return;
      }
      void import("voice-glow")
        .then(({ VoiceBeam }) => {
          if (mounted && !motion.matches) setBeam(() => VoiceBeam);
        })
        .catch(() => {
          /* O gravador e o cronômetro também funcionam offline. */
        });
    };
    sync();
    motion.addEventListener("change", sync);
    return () => {
      mounted = false;
      motion.removeEventListener("change", sync);
    };
  }, []);
  return (
    <div className="inspection-recording">
      <div className="inspection-recording-heading">
        <p role="status" className="min-w-0 break-words font-semibold">
          <span className="inspection-recording-dot" aria-hidden />
          Gravando · {capture.destination}
        </p>
        <span
          role="timer"
          aria-label="Tempo de gravação"
          className="shrink-0 font-mono tabular-nums"
        >
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </span>
      </div>
      {Beam && (
        <div aria-hidden="true" className="inspection-recording-light">
          <Beam
            type="pill"
            theme="dark"
            level={capture.level}
            idle={0}
            bands={false}
            colors={voicePalette[agency]}
            staticColors
            attack={0.12}
            release={0.33}
            sensitivity={2.8}
            threshold={0.012}
            reach={1.35}
            flow={18}
            strength={0.95}
            className="h-full w-full"
          >
            <span />
          </Beam>
        </div>
      )}
    </div>
  );
}

export function EvidenceToolbar(props: {
  agency: "cordial" | "morar";
  room: string;
  item?: string;
  capture: VoiceCaptureState | null;
  error: string | null;
  onRecord: () => void;
  onStop: () => void;
  onCamera: () => void;
  onGallery: () => void;
  onWrite: () => void;
  onRoom: () => void;
}) {
  const { capture } = props;
  const active = capture?.phase === "recording";
  const Target = props.item ? ListChecks : DoorOpen;
  return (
    <section
      role="group"
      aria-label="Ações do cômodo"
      className="inspection-capture mb-4 rounded-xl border"
      data-agency={props.agency}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 px-3 pt-2">
        <div className="flex min-h-11 min-w-0 items-center gap-2.5">
          <Target className="size-5 shrink-0" aria-hidden />
          <div className="min-w-0 leading-tight">
            <span className="text-xs text-foreground/70">
              {props.item ? "Item em " + props.room : "Cômodo inteiro"}
            </span>
            <p className="break-words font-semibold">{props.item || props.room}</p>
          </div>
        </div>
        {props.item && (
          <button
            type="button"
            disabled={Boolean(capture)}
            onClick={props.onRoom}
            className="min-h-11 text-xs font-semibold underline"
          >
            Usar cômodo inteiro
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 px-3 pt-2">
        <button
          type="button"
          className="inspection-capture-action"
          data-recording={active}
          disabled={Boolean(capture && !active)}
          onClick={active ? props.onStop : props.onRecord}
        >
          <span className="inspection-capture-icon">
            {active ? <Square aria-hidden /> : <Mic aria-hidden />}
          </span>
          {active ? "Parar e salvar" : "Gravar áudio"}
        </button>
        <button
          type="button"
          className="inspection-capture-action"
          onClick={props.onCamera}
          disabled={Boolean(capture)}
        >
          <span className="inspection-capture-icon">
            <Camera aria-hidden />
          </span>
          Tirar foto
        </button>
      </div>
      {capture?.phase === "recording" ? (
        <RecordingFeedback capture={capture} agency={props.agency} />
      ) : (
        capture && (
          <p role="status" className="mx-3 mt-2 rounded-lg bg-card px-2.5 py-2 text-sm font-medium">
            {capture.phase === "permission"
              ? "Aguardando permissão do microfone"
              : "Salvando áudio no aparelho"}{" "}
            · {capture.destination}
          </p>
        )
      )}
      {props.error && (
        <p role="alert" className="mx-3 mt-2 text-sm text-destructive">
          {props.error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 px-3">
        <button
          type="button"
          disabled={Boolean(capture)}
          onClick={props.onGallery}
          className="inspection-capture-secondary"
        >
          <Images aria-hidden />
          Adicionar fotos
        </button>
        <button type="button" onClick={props.onWrite} className="inspection-capture-secondary">
          <Keyboard aria-hidden />
          Escrever descrição
        </button>
      </div>
    </section>
  );
}
