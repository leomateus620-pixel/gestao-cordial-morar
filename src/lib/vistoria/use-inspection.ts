import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/auth-mock";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  cacheInspection,
  cachedInspection,
  listPending,
  patchPending,
  pendingKey,
  putPending,
  removePending,
  stabilizePending,
  type PendingEntry,
} from "./local-store";
import { backoffDelay, friendlyUploadError, isDue, nextWakeIn } from "./retry-backoff";
import { mediaPath } from "./model";
import {
  createNote,
  getInspection,
  registerMedia,
  type InspectionFull,
} from "./vistoria.functions";
import { deleteVoiceNote, transcribeNote } from "./voice.functions";
import { extFromMime } from "./audio-format";
import { clientTranscriptionWait, nextTranscriptionWake, pickNextTranscription } from "./transcription-runner";
import type { MediaRow, NoteRow } from "./types";
import { MAX_SIDE } from "./image-prepare";

export const BUCKET = "inspection-media";
export const inspectionKey = (id: string, userId?: string) =>
  ["inspection", userId ?? "signed-out", id] as const;

export type SaveState = {
  kind: "idle" | "saving" | "saved" | "error" | "conflict";
  at?: string;
  message?: string;
};

export function useInspection(id: string) {
  const user = useSession();
  const fetchFull = useServerFn(getInspection);
  return useQuery({
    queryKey: inspectionKey(id, user?.id),
    enabled: Boolean(user),
    networkMode: "always",
    queryFn: async () => {
      const cached = user
        ? await cachedInspection<InspectionFull>(user.id, id).catch(() => undefined)
        : undefined;
      if (!navigator.onLine && cached) return { ...cached, cacheMode: true };
      try {
        const data = await fetchFull({ data: { id } });
        if (user) await cacheInspection(user.id, id, data).catch(() => undefined);
        return { ...data, cacheMode: false };
      } catch (e) {
        // Authorization failures must never fall back to an old authorized view.
        const message = e instanceof Error ? e.message : "";
        if (cached && (!navigator.onLine || /fetch|network|conexão|Failed to fetch/i.test(message)))
          return { ...cached, cacheMode: true };
        throw e;
      }
    },
    staleTime: 10_000,
  });
}

/** Envolve chamadas de gravação com estado de salvamento real (só "salvo" após o servidor confirmar). */
export function useSaver(id: string) {
  const user = useSession();
  const qc = useQueryClient();
  const [state, setState] = useState<SaveState>({ kind: "idle" });
  const inFlight = useRef(0);
  const run = useCallback(
    async <T>(
      fn: () => Promise<T>,
      apply?: (full: InspectionFull, result: T) => InspectionFull,
    ): Promise<T | undefined> => {
      inFlight.current++;
      setState({ kind: "saving" });
      try {
        const res = await fn();
        if (apply)
          qc.setQueryData<InspectionFull>(inspectionKey(id, user?.id), (cur) =>
            cur ? apply(cur, res) : cur,
          );
        inFlight.current--;
        setState(
          inFlight.current ? { kind: "saving" } : { kind: "saved", at: new Date().toISOString() },
        );
        void qc.invalidateQueries({ queryKey: inspectionKey(id, user?.id) });
        return res;
      } catch (e) {
        inFlight.current--;
        const msg = e instanceof Error ? e.message : "Falha ao salvar";
        const conflict = msg.startsWith("CONFLITO");
        setState({
          kind: conflict ? "conflict" : "error",
          message: msg.replace(/^CONFLITO: /, ""),
        });
        if (conflict) void qc.invalidateQueries({ queryKey: inspectionKey(id, user?.id) });
        throw e;
      }
    },
    [id, qc, user?.id],
  );
  return { state, run };
}

export function replaceRow<T extends { id: string }>(list: T[], row: T): T[] {
  const i = list.findIndex((r) => r.id === row.id);
  if (i < 0) return [...list, row];
  const copy = list.slice();
  copy[i] = row;
  return copy;
}

/**
 * Fila local → servidor, concorrência 1. Remove do aparelho só depois do
 * registro confirmado. Retoma ao abrir a tela e ao reconectar.
 */
export function useLocalQueue(userId: string | undefined, inspectionId: string) {
  const qc = useQueryClient();
  const register = useServerFn(registerMedia);
  const addNote = useServerFn(createNote);
  const removeNote = useServerFn(deleteVoiceNote);
  const [stored, setPending] = useState<PendingEntry[]>([]);
  const [sendingKey, setSendingKey] = useState<string | null>(null);
  const pending = useMemo(
    () =>
      stored.map((entry) =>
        entry.status === "enviando" && entry.key !== sendingKey
          ? { ...entry, status: "local" as const }
          : entry,
      ),
    [stored, sendingKey],
  );
  const running = useRef(false);
  const pausedRooms = useRef(new Set<string>());
  const completion = useRef<Promise<void>>(Promise.resolve());
  const finish = useRef<() => void>(() => undefined);
  const [unpersisted, setUnpersisted] = useState<PendingEntry[]>([]);
  const volatile = useRef(new Map<string, PendingEntry>());
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const wakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleWake = useRef<() => void>(() => undefined);
  const clearWake = () => {
    if (wakeTimer.current) clearTimeout(wakeTimer.current);
    wakeTimer.current = null;
  };

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const list = await listPending(userId, inspectionId);
      if (alive.current) {
        setPending((prev) => stabilizePending(prev, list));
        setError(null);
      }
    } catch {
      setError("Não foi possível ler os arquivos no aparelho. A emissão está bloqueada.");
    }
  }, [userId, inspectionId]);

  const process = useCallback(async () => {
    if (!userId || running.current || !navigator.onLine || document.hidden) return;
    running.current = true;
    completion.current = new Promise((resolve) => {
      finish.current = resolve;
    });
    try {
      const list = await listPending(userId, inspectionId);
      for (const e of list) {
        if (!alive.current || document.visibilityState === "hidden") break;
        if (pausedRooms.current.has(e.roomId)) continue;
        // Esgotado (5 falhas) aguarda "tentar de novo"; em espera é pulado sem travar os outros.
        if (!isDue(e, Date.now())) continue;
        if (!navigator.onLine) break;
        setSendingKey(e.key);
        await patchPending(e.key, { status: "enviando" });
        await refresh();
        try {
          const ext = e.kind === "photo" ? "jpg" : (extFromMime(e.mime) ?? "wav");
          const path = mediaPath(e.inspectionId, e.roomId, e.clientKey, ext);
          const up = await supabase.storage
            .from(BUCKET)
            .upload(path, e.blob, { contentType: e.mime, upsert: false });
          if (up.error && !/exists|duplicate/i.test(up.error.message))
            throw new Error(up.error.message);
          if (!alive.current || pausedRooms.current.has(e.roomId)) continue;
          if (e.kind === "photo") {
            const saved: MediaRow = await register({
              data: {
                inspectionId: e.inspectionId,
                roomId: e.roomId,
                itemId: e.itemId,
                clientKey: e.clientKey,
                storagePath: path,
                width: e.width ?? null,
                height: e.height ?? null,
                takenAt: e.takenAt,
                timeSource: e.timeSource,
                caption: e.caption ?? null,
              },
            });
            if (saved?.id && alive.current) {
              const queryKey = inspectionKey(inspectionId, userId);
              await qc.cancelQueries({ queryKey, exact: true });
              qc.setQueryData<InspectionFull>(
                queryKey,
                (full) => full && { ...full, media: replaceRow(full.media, saved) },
              );
            }
          } else {
            await addNote({
              data: {
                inspectionId: e.inspectionId,
                roomId: e.roomId,
                itemId: e.itemId,
                clientKey: e.clientKey,
                source: "voz",
                audioPath: path,
                audioMime: e.mime,
                audioSeconds: e.seconds ?? null,
                text: null,
              },
            });
            await removePending(e.key);
            // Regravação: o anterior só sai depois do novo confirmado. Falha aqui
            // mantém os dois (nunca deixa o relato sem áudio).
            if (e.replacesNoteId)
              await removeNote({ data: { noteId: e.replacesNoteId, reason: "regravar" } }).catch(
                (err) => console.warn("[vistoria] relato anterior mantido", err),
              );
            // A transcrição automática roda à parte (useTranscriptionRunner).
          }
          await removePending(e.key);
          void qc.invalidateQueries({ queryKey: inspectionKey(inspectionId, userId) });
        } catch (err) {
          // Detalhe técnico só no console; na tela, mensagem amigável.
          console.warn("[vistoria] falha no envio", (err as { name?: string })?.name);
          const attempts = e.attempts + 1;
          await patchPending(e.key, {
            status: "erro",
            attempts,
            error: friendlyUploadError(navigator.onLine),
            nextAttemptAt: Date.now() + backoffDelay(attempts),
          });
        }
        await refresh();
      }
    } catch (e) {
      console.warn("[vistoria] fila local indisponível", e);
      setError("Não foi possível acessar as fotos guardadas neste aparelho. Não feche esta tela.");
    } finally {
      if (alive.current) setSendingKey(null);
      running.current = false;
      finish.current();
      scheduleWake.current();
    }
  }, [userId, inspectionId, register, addNote, removeNote, qc, refresh]);

  /** Ignora a espera dos que ainda têm tentativas e tenta na hora. */
  const kick = useCallback(async () => {
    if (!userId) return;
    try {
      for (const e of await listPending(userId, inspectionId))
        if (e.status === "erro" && e.attempts < 5 && e.nextAttemptAt)
          await patchPending(e.key, { nextAttemptAt: null });
    } catch {
      /* refresh mostra o erro */
    }
    await refresh();
    await process();
  }, [userId, inspectionId, refresh, process]);

  useEffect(() => {
    alive.current = true;
    scheduleWake.current = () => {
      clearWake();
      if (!alive.current || document.visibilityState === "hidden" || !navigator.onLine || !userId)
        return;
      void listPending(userId, inspectionId)
        .then((list) => {
          const wait = nextWakeIn(list, Date.now());
          if (wait === null || !alive.current || document.visibilityState === "hidden") return;
          clearWake();
          wakeTimer.current = setTimeout(() => {
            wakeTimer.current = null;
            void refresh().then(process);
          }, wait + 50);
        })
        .catch(() => undefined);
    };
    void refresh().then(process);
    const online = () => void kick();
    const offline = () => clearWake();
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    const vis = () => {
      if (document.visibilityState === "visible") void process();
      else clearWake();
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      alive.current = false;
      clearWake();
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [refresh, process, kick, userId, inspectionId]);

  const retry = useCallback(
    async (key: string) => {
      await patchPending(key, { status: "local", attempts: 0, error: null, nextAttemptAt: null });
      await refresh();
      await process();
    },
    [refresh, process],
  );
  const stage = async (entry: Omit<PendingEntry, "key">) => {
    const key = pendingKey(entry.userId, entry.inspectionId, entry.clientKey);
    try {
      await putPending(entry);
      if (volatile.current.delete(key)) setUnpersisted([...volatile.current.values()]);
      return true;
    } catch (e) {
      const failed = {
        ...entry,
        key,
        error:
          (e as { name?: string })?.name === "QuotaExceededError"
            ? "Sem espaço no armazenamento do navegador. Libere espaço e tente salvar novamente"
            : "Não foi possível gravar no armazenamento do navegador",
      };
      volatile.current.set(key, failed);
      setUnpersisted([...volatile.current.values()]);
      return false;
    }
  };
  const retryLocal = async (key: string) => {
    const entry = volatile.current.get(key);
    if (!entry) return;
    const ok = await stage(entry);
    if (ok) {
      await refresh();
      void process();
    }
  };
  const pauseRoom = async (roomId: string) => {
    pausedRooms.current.add(roomId);
    await completion.current;
  };
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (unpersisted.length) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, [unpersisted.length]);
  return {
    pending,
    refresh,
    process,
    retry,
    error,
    unpersisted,
    stage,
    retryLocal,
    pauseRoom,
    hasUnpersisted: () => volatile.current.size > 0,
    resumeRoom: (roomId: string) => {
      pausedRooms.current.delete(roomId);
      void process();
    },
    forgetRoom: (roomId: string) => {
      for (const [key, entry] of volatile.current) {
        if (entry.roomId === roomId) volatile.current.delete(key);
      }
      setUnpersisted([...volatile.current.values()]);
    },
  };
}

/**
 * URLs de prévia locais, incrementais: cria só para chave nova (usando a
 * miniatura quando houver) e revoga só a que saiu; tudo é revogado ao desmontar.
 */
export function useObjectUrls(entries: PendingEntry[]) {
  const map = useRef(new Map<string, string>());
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const cur = map.current;
    const wanted = new Set<string>();
    let changed = false;
    for (const e of entries) {
      if (e.kind !== "photo") continue;
      const image =
        e.thumb ?? (e.width && e.height && Math.max(e.width, e.height) <= MAX_SIDE ? e.blob : null);
      if (!image) continue;
      wanted.add(e.key);
      if (!cur.has(e.key)) {
        cur.set(e.key, URL.createObjectURL(image));
        changed = true;
      }
    }
    for (const [k, u] of cur)
      if (!wanted.has(k)) {
        URL.revokeObjectURL(u);
        cur.delete(k);
        changed = true;
      }
    if (changed) setUrls(Object.fromEntries(cur));
  }, [entries]);
  useEffect(() => {
    const cur = map.current;
    return () => {
      for (const u of cur.values()) URL.revokeObjectURL(u);
      cur.clear();
    };
  }, []);
  return urls;
}

/**
 * Transcrição automática dos relatos de voz, uma por vez, separada da fila de
 * envio. Dispara ao abrir a vistoria, quando os relatos mudam (envio novo) e ao
 * reconectar. Desligada → não roda e não conta tentativa.
 */
export function useTranscriptionRunner(
  userId: string | undefined,
  inspectionId: string,
  notes: NoteRow[] | undefined,
  voiceReady: boolean,
  readOnly: boolean,
) {
  const qc = useQueryClient();
  const transcribe = useServerFn(transcribeNote);
  const running = useRef(false);
  const localWait = useRef(new Map<string, { until: number; fails: number }>());
  const notesRef = useRef(notes ?? []);
  notesRef.current = notes ?? [];
  const [tick, setTick] = useState(0);
  const enabled = Boolean(userId) && voiceReady && !readOnly;

  const waits = () => new Map([...localWait.current].map(([k, v]) => [k, v.until]));

  const pollingRequests = useRef(new Set<AbortController>());
  useEffect(() => {
    const requests = pollingRequests.current;
    return () => {
      for (const request of requests) request.abort();
      requests.clear();
    };
  }, [userId, inspectionId]);
  // A chamada de transcrição só termina após o provedor responder. Enquanto
  // isso, uma leitura curta da reserva confirma quando ele realmente iniciou.
  const requestTranscription = useCallback(
    async (noteId: string, manual = false) => {
      const abort = new AbortController();
      pollingRequests.current.add(abort);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const checkLease = async () => {
        try {
          if (!abort.signal.aborted && !document.hidden && navigator.onLine) {
            const { data } = await supabase
              .from("inspection_notes")
              .select("transcription_state,transcription_lease_until")
              .eq("inspection_id", inspectionId)
              .eq("id", noteId)
              .abortSignal(abort.signal)
              .maybeSingle();
            if (!abort.signal.aborted && data?.transcription_state === "transcrevendo") {
              qc.setQueryData<InspectionFull>(inspectionKey(inspectionId, userId), (f) =>
                f
                  ? {
                      ...f,
                      notes: f.notes.map((n) =>
                        n.id === noteId &&
                        !n.transcript_original &&
                        n.status === "pendente_transcricao"
                          ? {
                              ...n,
                              transcription_state: "transcrevendo",
                              transcription_lease_until: data.transcription_lease_until,
                            }
                          : n,
                      ),
                    }
                  : f,
              );
            }
          }
        } catch {
          /* O resultado da chamada principal continua sendo a confirmação final. */
        }
        if (!abort.signal.aborted) timer = setTimeout(() => void checkLease(), 4_000);
      };
      timer = setTimeout(() => void checkLease(), 2_000);
      try {
        return (await transcribe({ data: { noteId, manual } })) as NoteRow | null;
      } finally {
        abort.abort();
        pollingRequests.current.delete(abort);
        clearTimeout(timer);
      }
    },
    [inspectionId, userId, qc, transcribe],
  );

  const run = useCallback(async () => {
    if (
      !enabled ||
      running.current ||
      !navigator.onLine ||
      !pickNextTranscription(notesRef.current, Date.now(), waits())
    )
      return;
    running.current = true;
    try {
      for (;;) {
        const next = pickNextTranscription(notesRef.current, Date.now(), waits());
        if (!next) break;
        try {
          const row = await requestTranscription(next.id);
          // Evita repetir a mesma nota antes de a lista atualizar.
          localWait.current.set(next.id, { until: Date.now() + 5_000, fails: 0 });
          if (row?.id)
            qc.setQueryData<InspectionFull>(inspectionKey(inspectionId, userId), (f) =>
              f
                ? {
                    ...f,
                    notes: f.notes.some((n) => n.id === row.id)
                      ? replaceRow(f.notes, row)
                      : f.notes,
                  }
                : f,
            );
          // Sem avanço (outra tela reservou): espera curta para não repetir já.
          if (
            !row ||
            row.transcription_state === "transcrevendo" ||
            row.transcription_state === "falhou"
          )
            localWait.current.set(next.id, { until: Date.now() + backoffDelay(1), fails: 0 });
        } catch (err) {
          console.warn("[vistoria] transcrição adiada", err);
          const fails = (localWait.current.get(next.id)?.fails ?? 0) + 1;
          const until = clientTranscriptionWait(fails, Date.now());
          localWait.current.set(next.id, { until, fails });
          if (until === Infinity) {
            // A resposta pode ter se perdido depois de o servidor salvar o texto.
            await qc.invalidateQueries({ queryKey: inspectionKey(inspectionId, userId) });
          }
        }
        if (!navigator.onLine) break;
      }
    } finally {
      running.current = false;
      setTick((t) => t + 1);
    }
  }, [enabled, requestTranscription, qc, inspectionId, userId]);

  useEffect(() => {
    if (!enabled) return;
    void run();
    const wait = nextTranscriptionWake(notesRef.current, Date.now(), waits());
    const t =
      wait === null ? null : setTimeout(() => void run(), Math.min(wait + 100, 2_147_000_000));
    const online = () => {
      for (const [id, wait] of localWait.current) {
        if (wait.fails > 0) localWait.current.delete(id);
      }
      void run();
    };
    window.addEventListener("online", online);
    return () => {
      if (t) clearTimeout(t);
      window.removeEventListener("online", online);
    };
  }, [enabled, run, notes, tick]);

  /** "Tentar de novo" manual: ignora esperas locais e libera o limite no servidor. */
  const retryNow = useCallback(
    async (noteId: string) => {
      if (!enabled) return null;
      // O laço automático aguarda a resposta desta tentativa manual.
      localWait.current.set(noteId, { until: Infinity, fails: 0 });
      try {
        const row = await requestTranscription(noteId, true);
        localWait.current.set(noteId, { until: Date.now() + 5_000, fails: 0 });
        if (row?.id)
          qc.setQueryData<InspectionFull>(inspectionKey(inspectionId, userId), (f) =>
            f ? { ...f, notes: replaceRow(f.notes, row) } : f,
          );
        return row;
      } catch (error) {
        localWait.current.set(noteId, { until: Infinity, fails: 1 });
        await qc.invalidateQueries({ queryKey: inspectionKey(inspectionId, userId) });
        throw error;
      } finally {
        setTick((t) => t + 1);
      }
    },
    [enabled, requestTranscription, qc, inspectionId, userId],
  );
  /** Exclusão: esquece a nota no laço local. */
  const forget = useCallback((noteId: string) => localWait.current.delete(noteId), []);
  const isRetryPaused = (id: string) => {
    const wait = localWait.current.get(id);
    return wait?.until === Infinity && wait.fails > 0;
  };
  return { retryNow, forget, isRetryPaused };
}
