import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/lib/auth-mock";
import { useDraftRow, useDrafts } from "@/lib/vistoria/drafts";
import { newClientKey, type PendingEntry } from "@/lib/vistoria/local-store";
import {
  MAX_NOTE_TEXT_LENGTH,
  observationText,
  readableTranscript,
  type OrganizedObservation,
  type VoiceContext,
} from "@/lib/vistoria/model";
import type { ItemRow, NoteRow } from "@/lib/vistoria/types";
import { inspectionKey, replaceRow, useLocalQueue, useSaver } from "@/lib/vistoria/use-inspection";
import {
  createNote,
  signInspectionFiles,
  updateItem,
  type InspectionFull,
} from "@/lib/vistoria/vistoria.functions";
import { deleteVoiceNote, transcribeNote } from "@/lib/vistoria/voice.functions";
import { pendingKey, removePending } from "@/lib/vistoria/local-store";
import { transcriptionLabel, transcriptionView } from "@/lib/vistoria/transcription-runner";
import type { useTranscriptionRunner } from "@/lib/vistoria/use-inspection";
type Runner = ReturnType<typeof useTranscriptionRunner>;
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Clock3, Headphones, Keyboard, Loader2, Mic, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { fmtInspectionTime as fmt } from "@/lib/vistoria/ui";
type Saver = ReturnType<typeof useSaver>;
type Queue = ReturnType<typeof useLocalQueue>;
export function NotesBlock(props: {
  notes: NoteRow[];
  rental?: boolean;
  items: ItemRow[];
  readOnly: boolean;
  saver: Saver;
  voiceReady: boolean;
  voiceLookup?: "error" | "loaded" | "loading";
  voiceAdmin?: boolean;
  runner?: Runner;
  onRerecord?: (note: NoteRow) => void;
  onReviewConflict: () => void;
  onRetry: (key: string) => void;
  pending: PendingEntry[];
  inspectionId: string;
  currentCtx: React.MutableRefObject<VoiceContext | null>;
  mode: "none" | "texto";
  setMode: (m: "none" | "texto") => void;
  roomId: string;
  roomName: string;
  itemId: string | null;
}) {
  const add = useServerFn(createNote);
  const { controller } = useDrafts();
  const draft = useDraftRow(
    "narrative",
    { text: "", clientKey: "" },
    `narrative:${props.itemId ?? "general"}`,
    props.roomId,
  );
  const [saving, setSaving] = useState(false);
  const context = [props.roomName, props.items.find((it) => it.id === props.itemId)?.name]
    .filter(Boolean)
    .join(" · ");
  const remoteKeys = new Set(props.notes.map((note) => note.client_key));
  const waiting = props.pending.filter(
    (entry) => entry.kind === "audio" && !remoteKeys.has(entry.clientKey),
  );
  const actionClass =
    "inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold text-primary hover:bg-primary/5";
  return (
    <section
      aria-labelledby="room-notes-title"
      className="space-y-3 rounded-xl border border-border p-3 sm:p-4"
    >
      <h3 id="room-notes-title" className="text-base font-semibold">
        Descrição e áudios
      </h3>
      {!props.readOnly && props.mode !== "texto" && draft.value.text && (
        <button type="button" className={actionClass} onClick={() => props.setMode("texto")}>
          <Keyboard className="size-4" aria-hidden /> Retomar descrição
        </button>
      )}
      {!props.readOnly && props.mode === "texto" && (
        <div className="premium-card space-y-2 rounded-xl p-3">
          <label className="block text-sm font-medium">
            {props.itemId
              ? `Descrição do item · ${context}`
              : `Descrição do cômodo · ${props.roomName}`}
            <Textarea
              id="note-text"
              aria-label={props.rental ? "Descrição do cômodo" : "Relato digitado"}
              rows={5}
              disabled={saving}
              placeholder="Descreva o que observou. O texto fica neste ambiente."
              value={draft.value.text}
              onChange={(e) =>
                draft.set({
                  text: e.target.value,
                  clientKey: draft.value.clientKey || newClientKey(),
                })
              }
              className="mt-2 scroll-mt-52"
            />
          </label>
          <p className="text-xs text-foreground/60">
            Fechar ou mudar de ambiente mantém este rascunho no aparelho.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className="min-h-11 flex-1 rounded-xl border text-sm"
              onClick={() => props.setMode("none")}
            >
              Fechar editor
            </button>
            <button
              type="button"
              disabled={
                saving ||
                !draft.value.text.trim() ||
                draft.view?.status === "persisting" ||
                draft.view?.status === "error"
              }
              className="min-h-11 flex-1 rounded-xl bg-primary px-2 text-sm font-semibold text-primary-foreground disabled:opacity-40"
              onClick={async () => {
                setSaving(true);
                try {
                  await controller.ensureLocal();
                  await controller.flush();
                  const row = await props.saver.run(
                    () =>
                      add({
                        data: {
                          inspectionId: props.inspectionId,
                          roomId: props.roomId,
                          itemId: props.itemId,
                          clientKey: draft.value.clientKey,
                          source: "texto",
                          audioPath: null,
                          audioMime: null,
                          audioSeconds: null,
                          text: draft.value.text.trim(),
                        },
                      }),
                    (f, n) => ({ ...f, notes: replaceRow(f.notes, n) }),
                  );
                  if (row) {
                    await draft.discard();
                    props.setMode("none");
                    toast.success("Descrição salva. Revise o texto para incluí-lo no termo.");
                  }
                } catch (e) {
                  toast.error(
                    e instanceof Error
                      ? e.message
                      : "Falha ao salvar o relato. O rascunho foi preservado.",
                  );
                } finally {
                  setSaving(false);
                }
              }}
            >
              {props.rental ? "Salvar descrição" : "Salvar relato"}
            </button>
          </div>
        </div>
      )}
      {(waiting.length > 0 || props.notes.length > 0) && (
        <ul className="space-y-3">
          {waiting.map((entry) => (
            <li key={entry.key}>
              <PendingAudio
                entry={entry}
                destination={
                  entry.itemId
                    ? `Item · ${props.items.find((item) => item.id === entry.itemId)?.name ?? "Item da vistoria"}`
                    : `Cômodo · ${props.roomName}`
                }
                onRetry={props.readOnly ? undefined : props.onRetry}
              />
            </li>
          ))}
          {props.notes.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              roomName={props.roomName}
              items={props.items}
              readOnly={props.readOnly}
              saver={props.saver}
              voiceReady={props.voiceReady}
              voiceLookup={props.voiceLookup}
              voiceAdmin={Boolean(props.voiceAdmin)}
              runner={props.runner}
              onRerecord={props.onRerecord}
              onReviewConflict={props.onReviewConflict}
              currentCtx={props.currentCtx}
              inspectionId={props.inspectionId}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function PendingAudio({
  entry,
  destination,
  onRetry,
}: {
  entry: PendingEntry;
  destination: string;
  onRetry?: (key: string) => void;
}) {
  const [listening, setListening] = useState(false);
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!listening) return;
    const source = URL.createObjectURL(entry.blob);
    setUrl(source);
    return () => URL.revokeObjectURL(source);
  }, [entry.blob, listening]);
  return (
    <div className="rounded-xl border p-3 text-sm">
      <div className="flex items-center gap-2">
        <Mic className="size-4" aria-hidden />
        <strong>Áudio · {Math.round(entry.seconds ?? 0)} s</strong>
      </div>
      <p className="mt-1 text-xs text-foreground/70">{destination}</p>
      <div className="mt-2 space-y-1 text-xs" role="status">
        <p className="flex items-center gap-1.5 font-semibold">
          <Smartphone className="size-3.5" aria-hidden />
          Salvo neste aparelho
        </p>
        <p>
          {entry.status === "enviando"
            ? "Enviando áudio"
            : entry.status === "erro"
              ? entry.error || "Falha no envio"
              : "Aguardando envio"}
        </p>
      </div>
      {url ? (
        <audio controls aria-label="Áudio salvo neste aparelho" className="mt-2 w-full" src={url} />
      ) : (
        <button
          type="button"
          className="min-h-11 text-primary underline"
          onClick={() => setListening(true)}
        >
          Ouvir áudio
        </button>
      )}
      {entry.status === "erro" && onRetry && (
        <button
          type="button"
          className="min-h-11 px-2 text-destructive underline"
          onClick={() => onRetry(entry.key)}
        >
          Tentar novamente
        </button>
      )}
    </div>
  );
}

export function NoteCard({
  note,
  roomName,
  items,
  readOnly,
  saver,
  voiceReady,
  voiceLookup = "loaded",
  voiceAdmin,
  runner,
  onRerecord,
  onReviewConflict,
  currentCtx,
  inspectionId,
}: {
  note: NoteRow;
  roomName?: string;
  items: ItemRow[];
  readOnly: boolean;
  saver: Saver;
  voiceReady: boolean;
  voiceLookup?: "error" | "loaded" | "loading";
  voiceAdmin: boolean;
  runner?: Runner;
  onRerecord?: (note: NoteRow) => void;
  onReviewConflict?: () => void;
  currentCtx: React.MutableRefObject<VoiceContext | null>;
  inspectionId: string;
}) {
  const updItem = useServerFn(updateItem);
  const transcribe = useServerFn(transcribeNote);
  const removeVoice = useServerFn(deleteVoiceNote);
  const sign = useServerFn(signInspectionFiles);
  const qc = useQueryClient();
  const useSessionId = useSession()?.id;
  const draft = useDraftRow("note", note, note.id, note.room_id);
  const { controller } = useDrafts();
  const reviewText = draft.value.approved_text ?? note.transcript_original ?? "";
  const localStatus = draft.view?.entry.patch.status;
  const hasConflict = draft.view?.status === "conflict";
  const submitting =
    (localStatus === "revisado" || localStatus === "descartado") &&
    !hasConflict &&
    draft.view?.status !== "error";
  const reviewed = note.status === "revisado" && !draft.view;
  const textToApprove = reviewText.trim();
  const textTooLong = textToApprove.length > MAX_NOTE_TEXT_LENGTH;
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | "excluir" | "regravar">(null);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [target, setTarget] = useState<Record<number, string>>({});
  const obs: OrganizedObservation[] = note.suggestion?.observacoes ?? [];
  const savedLabel = {
    pendente_transcricao: "Aguardando transcrição",
    transcrito: "Aguardando sua revisão",
    revisado: "Revisado",
    descartado: "Descartado",
  }[note.status];
  let label = draft.view ? "Aguardando sua revisão" : savedLabel;
  if (submitting) {
    if (draft.view?.status === "persisting") label = "Salvando a decisão no aparelho…";
    else if (draft.view?.status === "sending") label = "Confirmando a decisão no servidor…";
    else
      label = localStatus === "revisado" ? "Aprovação aguardando envio." : "Descarte aguardando envio.";
  }

  function submitReview(status: "revisado" | "descartado") {
    // A decisão e o texto entram na mesma fila que a digitação, inclusive offline.
    draft.set(status === "revisado" ? { status, approved_text: textToApprove } : { status });
    void controller.flush();
  }

  const view = transcriptionView(note, Date.now());
  const needsTranscription =
    note.status !== "descartado" &&
    note.status !== "revisado" &&
    view !== "nenhum" &&
    view !== "concluida";
  const tLabel = !needsTranscription
    ? null
    : voiceLookup !== "loaded" && view !== "transcrevendo"
      ? {
          text:
            voiceLookup === "loading"
              ? "Verificando disponibilidade da transcrição…"
              : "Não foi possível consultar a transcrição. O áudio está salvo.",
          spinner: false,
          retry: false,
        }
      : transcriptionLabel(view, {
          clientPaused: runner?.isRetryPaused(note.id),
          voiceReady: voiceReady || view === "transcrevendo",
          isAdmin: voiceAdmin,
          error: note.transcription_error,
        });
  const hasApproved = Boolean(note.approved_text?.trim()) || note.status === "revisado";

  async function runTranscribe() {
    void currentCtx;
    setBusy(true);
    try {
      const row = runner
        ? await runner.retryNow(note.id)
        : ((await transcribe({ data: { noteId: note.id, manual: true } })) as NoteRow | null);
      if (row && !runner)
        qc.setQueryData<InspectionFull>(inspectionKey(inspectionId, useSessionId), (f) =>
          f ? { ...f, notes: replaceRow(f.notes, row) } : f,
        );
      if (row?.transcript_original) toast.success("Transcrição salva. Revise antes de aprovar.");
      else if (row?.transcription_state === "falhou")
        toast.error(`Não foi possível transcrever: ${row.transcription_error ?? "tente de novo."}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível transcrever agora.");
    } finally {
      setBusy(false);
    }
  }

  async function runDelete() {
    setBusy(true);
    try {
      const res = await removeVoice({ data: { noteId: note.id, reason: "excluir" } });
      runner?.forget(note.id);
      if (useSessionId)
        await removePending(pendingKey(useSessionId, inspectionId, res.clientKey)).catch(
          () => undefined,
        );
      qc.setQueryData<InspectionFull>(inspectionKey(inspectionId, useSessionId), (f) =>
        f ? { ...f, notes: f.notes.filter((n) => n.id !== note.id) } : f,
      );
      void qc.invalidateQueries({ queryKey: inspectionKey(inspectionId, useSessionId) });
      toast.success("Áudio excluído.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível excluir o áudio.");
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  return (
    <li className="premium-card rounded-2xl p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <strong className="inline-flex items-center gap-2">
            {note.source === "voz" ? (
              <Mic className="size-4" aria-hidden />
            ) : (
              <Keyboard className="size-4" aria-hidden />
            )}
            {note.source === "voz"
              ? `Áudio${note.audio_seconds == null ? "" : " · " + Math.round(note.audio_seconds) + " s"}`
              : "Relato digitado"}
          </strong>
          <p className="mt-1 text-xs text-foreground/70">
            {note.item_id
              ? `Item · ${items.find((item) => item.id === note.item_id)?.name ?? "Item da vistoria"}`
              : roomName
                ? `Cômodo · ${roomName}`
                : "Cômodo inteiro"}{" "}
            · {fmt(note.created_at)}
          </p>
        </div>
        {(draft.view ||
          view === "nenhum" ||
          view === "concluida" ||
          note.status === "revisado" ||
          note.status === "descartado") && (
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border bg-primary/5 px-2 py-1 text-xs font-semibold"
            role="status"
          >
            {reviewed ? (
              <CheckCircle2 className="size-3.5" aria-hidden />
            ) : (
              <Clock3 className="size-3.5" aria-hidden />
            )}
            {label}
          </span>
        )}
      </div>
      {note.audio_path &&
        (audioUrl ? (
          <audio
            controls
            aria-label="Áudio original"
            onError={() => {
              setAudioUrl(null);
              setAudioError(true);
            }}
            controlsList="nodownload noplaybackrate"
            src={audioUrl}
            className="mt-2 w-full"
          />
        ) : (
          <button
            type="button"
            disabled={loadingAudio}
            className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"
            onClick={async () => {
              try {
                setLoadingAudio(true);
                setAudioError(false);
                const u = await sign({ data: { inspectionId, paths: [note.audio_path] } });
                const url = u[note.audio_path!];
                if (!url) throw new Error();
                setAudioUrl(url);
              } catch {
                setAudioError(true);
              } finally {
                setLoadingAudio(false);
              }
            }}
          >
            <Headphones aria-hidden className="size-4" />
            {loadingAudio ? "Abrindo áudio…" : "Ouvir áudio original"}
          </button>
        ))}
      {audioError && (
        <p role="alert" className="text-xs text-destructive">
          Não foi possível abrir o áudio. Confira a conexão e tente novamente.
        </p>
      )}
      {obs.length > 0 && (
        <div className="mt-2 space-y-2">
          <h4 className="text-sm font-semibold">Transcrição organizada</h4>
          {obs.map((o, i) => (
            <div key={i} className="rounded-xl border border-input p-2">
              <p>{observationText(o) || "—"}</p>
              {!readOnly && (
                <div className="mt-2 flex gap-2">
                  <select
                    aria-label="Item de destino"
                    value={target[i] ?? ""}
                    onChange={(e) => setTarget({ ...target, [i]: e.target.value })}
                    className="h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="">Escolha o item</option>
                    {items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!target[i]}
                    className="min-h-11 rounded-xl bg-primary/10 px-3 text-xs font-semibold text-primary disabled:opacity-40"
                    onClick={() => {
                      const it = items.find((x) => x.id === target[i]);
                      if (!it) return;
                      const add = observationText(o);
                      void saver
                        .run(
                          () =>
                            updItem({
                              data: {
                                id: it.id,
                                expectedRevision: it.revision,
                                patch: { notes: [it.notes, add].filter(Boolean).join("\n") },
                              },
                            }),
                          (f, row) => ({ ...f, items: replaceRow(f.items, row) }),
                        )
                        .then(() =>
                          toast.success(
                            `Adicionado à observação de “${it.name}”. O estado do item não foi alterado.`,
                          ),
                        );
                    }}
                  >
                    Adicionar
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {note.source === "voz" && note.transcript_original && obs.length === 0 && (
        <section aria-label="Transcrição" className="mt-2 rounded-xl border border-input p-3">
          <h4 className="text-sm font-semibold">Transcrição</h4>
          <p className="mt-1 whitespace-pre-line text-sm">{readableTranscript(note.transcript_original)}</p>
        </section>
      )}
      {note.transcript_original && (
        <details className="mt-2 rounded-xl bg-foreground/4 p-2" open={note.source === "texto" && note.status !== "revisado"}>
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
            Registro original
          </summary>
          <p className="text-[11px] font-semibold text-foreground/55">
            {note.source === "voz" ? "Transcrição original" : "Texto original"}
          </p>
          <p className="whitespace-pre-wrap">{note.transcript_original}</p>
        </details>
      )}
      {tLabel && (
        <div className="mt-2 flex flex-wrap items-center gap-2" role="status" aria-live="polite">
          <p className="inline-flex items-center gap-1 text-xs text-foreground/70">
            {tLabel.spinner ? (
              <Loader2 aria-hidden className="size-3.5 motion-safe:animate-spin" />
            ) : (
              <Clock3 aria-hidden className="size-3.5" />
            )}
            {tLabel.text}
          </p>
          {(note.transcription_attempts ?? 0) > 0 && (
            <span className="text-xs text-foreground/70">
              Tentativas registradas · {note.transcription_attempts}
            </span>
          )}
          {tLabel.retry && !readOnly && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void runTranscribe()}
              className="inline-flex min-h-11 items-center rounded-xl border border-input px-3 text-xs font-semibold disabled:opacity-50"
            >
              Tentar de novo
            </button>
          )}
        </div>
      )}
      {note.source === "voz" && !readOnly && (
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            disabled={busy || !onRerecord}
            aria-label="Regravar este áudio"
            onClick={() => (hasApproved ? setConfirm("regravar") : onRerecord?.(note))}
            className="min-h-11 flex-1 rounded-xl border border-input px-3 text-xs font-semibold disabled:opacity-50"
          >
            Regravar
          </button>
          <button
            type="button"
            disabled={busy}
            aria-label="Excluir este áudio"
            onClick={() => setConfirm("excluir")}
            className="min-h-11 flex-1 rounded-xl border border-destructive/40 px-3 text-xs font-semibold text-destructive disabled:opacity-50"
          >
            Excluir áudio
          </button>
        </div>
      )}
      {confirm && (
        <div
          role="alertdialog"
          aria-label="Confirmar"
          className="mt-2 rounded-xl border border-input bg-background p-3"
        >
          <p className="text-sm">
            {confirm === "excluir"
              ? hasApproved
                ? "Excluir este áudio? O texto aprovado deste relato também será removido. Esta ação não pode ser desfeita."
                : "Excluir este áudio? Esta ação não pode ser desfeita."
              : "Regravar substitui este áudio e remove o texto aprovado deste relato depois que o novo for salvo. Continuar?"}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="min-h-11 flex-1 rounded-xl border border-input text-xs font-semibold"
              onClick={() => setConfirm(null)}
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={busy}
              className="min-h-11 flex-1 rounded-xl bg-destructive text-xs font-semibold text-destructive-foreground disabled:opacity-50"
              onClick={() => {
                if (confirm === "excluir") void runDelete();
                else {
                  setConfirm(null);
                  onRerecord?.(note);
                }
              }}
            >
              {confirm === "excluir" ? "Excluir" : "Regravar"}
            </button>
          </div>
        </div>
      )}
      {(!readOnly || note.status !== "pendente_transcricao") && (
        <div className="mt-2">
          <label htmlFor={`note-review-${note.id}`} className="mb-1.5 block text-sm font-semibold">
            {readOnly || reviewed
              ? "Texto do relato"
              : note.transcript_original
                ? "Revisar texto do relato"
                : "Digitar descrição manualmente"}
          </label>
          <Textarea
            id={`note-review-${note.id}`}
            disabled={readOnly || note.status === "descartado"}
            aria-label={
              note.status === "pendente_transcricao"
                ? "Digitar descrição manualmente"
                : "Texto aprovado do relato"
            }
            rows={3}
            maxLength={MAX_NOTE_TEXT_LENGTH}
            value={reviewText}
            onChange={(e) => draft.set({ approved_text: e.target.value, status: "transcrito" })}
          />
          {draft.view?.error && (
            <p role="alert" className="mt-2 text-xs text-destructive">
              {draft.view.error}
              {hasConflict && onReviewConflict && (
                <button
                  type="button"
                  className="ml-1 min-h-11 underline"
                  onClick={onReviewConflict}
                >
                  Comparar versões na revisão da vistoria
                </button>
              )}
            </p>
          )}
          {textTooLong && !readOnly && (
            <p role="alert" className="mt-2 text-xs text-destructive">
              O texto para aprovação deve ter até {MAX_NOTE_TEXT_LENGTH} caracteres.
            </p>
          )}
          {!readOnly && (
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                disabled={submitting || hasConflict || note.status === "descartado"}
                className="min-h-11 flex-1 rounded-xl border border-input text-xs font-semibold"
                onClick={() => submitReview("descartado")}
              >
                Descartar
              </button>
              <button
                type="button"
                disabled={submitting || hasConflict || reviewed || !textToApprove || textTooLong}
                className="min-h-11 flex-1 rounded-xl bg-primary text-xs font-semibold text-primary-foreground disabled:opacity-40"
                onClick={() => submitReview("revisado")}
              >
                {reviewed ? "Relato aprovado" : "Aprovar relato"}
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

/* ============================ Dados ============================ */
