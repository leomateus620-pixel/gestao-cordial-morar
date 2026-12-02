// Preparação de fotos e gravação de áudio no navegador.

import { prepareImageReduced, type PreparedImage } from "./image-prepare";

/** Redimensiona (máx. 2048 px) com decodificação reduzida, aplica orientação, regrava em JPEG (remove EXIF/GPS) e gera miniatura. */
export function prepareImage(file: Blob): Promise<PreparedImage> {
  return prepareImageReduced(file);
}

export const WAV_RATE = 16000;

/**
 * Reamostra para 16 kHz em Int16 enquanto grava (~1,9 MB/min em vez de
 * ~11 MB/min em Float32 a 48 kHz). Mantém a posição fracionária entre blocos.
 */
export function createPcmResampler(inRate: number, outRate = WAV_RATE) {
  const ratio = inRate / outRate;
  let pos = 0; // posição (em amostras de entrada) da próxima saída, relativa ao bloco atual
  let total = 0;
  return {
    push(d: Float32Array): Int16Array {
      const n = pos < d.length ? Math.floor((d.length - 1 - pos) / ratio) + 1 : 0;
      const out = new Int16Array(Math.max(0, n));
      for (let i = 0; i < out.length; i++) {
        const s = Math.max(-1, Math.min(1, d[Math.floor(pos + i * ratio)] ?? 0));
        out[i] = s < 0 ? s * 32768 : s * 32767;
      }
      pos = pos + out.length * ratio - d.length;
      total += out.length;
      return out;
    },
    get samples() {
      return total;
    },
  };
}

/** Monta o WAV a partir do cabeçalho e dos blocos, sem juntar tudo num único array. */
export function wavFromInt16(chunks: Int16Array[], rate = WAV_RATE): Blob {
  const samples = chunks.reduce((s, c) => s + c.length, 0);
  const h = new ArrayBuffer(44);
  const v = new DataView(h);
  const tag = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i));
  };
  tag(0, "RIFF");
  v.setUint32(4, 36 + samples * 2, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  tag(36, "data");
  v.setUint32(40, samples * 2, true);
  return new Blob([h, ...(chunks as BlobPart[])], { type: "audio/wav" });
}

export type AudioSegment = { blob: Blob; seconds: number };

export type Recorder = {
  stop: () => Promise<AudioSegment | null>;
  /** Separa um WAV completo mantendo o mesmo microfone e a mesma cadeia de áudio. */
  cutSegment: () => AudioSegment | null;
  cancel: () => void;
  level: () => number;
};

export async function startRecorder(onInterrupted?: () => void): Promise<Recorder> {
  if (!navigator.mediaDevices?.getUserMedia)
    throw new Error("Este navegador não permite gravar áudio.");
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
  });
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  let context: AudioContext | undefined;
  try {
    const ctx = (context = new Ctx());
    await ctx.resume();
    const source = ctx.createMediaStreamSource(stream);
    const node = ctx.createScriptProcessor(4096, 1, 1);
    const resampler = createPcmResampler(ctx.sampleRate);
    const chunks: Int16Array[] = [];
    let consumed = 0;
    let peak = 0;
    let done = false;
    node.onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);
      const out = resampler.push(input);
      if (out.length) chunks.push(out);
      peak = 0;
      for (let i = 0; i < input.length; i += 64) peak = Math.max(peak, Math.abs(input[i]));
    };
    source.connect(node);
    node.connect(ctx.destination);
    const track = stream.getAudioTracks()[0];
    const interrupt = () => {
      if (!done) onInterrupted?.();
    };
    const onState = () => {
      if (ctx.state === ("interrupted" as AudioContextState) || ctx.state === "suspended")
        interrupt();
    };
    if (!track || track.readyState === "ended") throw new Error("O microfone foi interrompido.");
    track.addEventListener("ended", interrupt);
    ctx.addEventListener("statechange", onState);
    const release = () => {
      done = true;
      track.removeEventListener("ended", interrupt);
      ctx.removeEventListener("statechange", onState);
      stream.getTracks().forEach((t) => t.stop());
      node.onaudioprocess = null;
      node.disconnect();
      source.disconnect();
      void ctx.close().catch(() => undefined);
    };
    const cut = (final: boolean) => {
      const seconds = (resampler.samples - consumed) / WAV_RATE;
      if (seconds === 0 || (seconds < 0.6 && (!final || !consumed))) {
        if (final && !consumed) throw new Error("Gravação muito curta. Fale por mais tempo.");
        return null;
      }
      consumed = resampler.samples;
      return { blob: wavFromInt16(chunks.splice(0)), seconds };
    };
    return {
      level: () => peak,
      cutSegment: () => (done ? null : cut(false)),
      cancel() {
        if (!done) release();
      },
      async stop() {
        if (done) throw new Error("Gravação já encerrada");
        release();
        return cut(true);
      },
    };
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    if (context) void context.close().catch(() => undefined);
    throw error;
  }
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Download compatível com iOS/Safari: compartilhar arquivo quando suportado, senão abrir o Blob. */
export async function deliverPdf(bytes: Uint8Array, filename: string) {
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const file = new File([blob], filename, { type: "application/pdf" });
  const isIOS =
    /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isIOS && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch {
      /* usuário cancelou: cai no fallback */
    }
  }
  const url = URL.createObjectURL(blob);
  if (isIOS) {
    window.open(url, "_blank");
  } else {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
