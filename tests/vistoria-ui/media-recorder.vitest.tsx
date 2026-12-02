import { afterEach, expect, it, vi } from "vitest";
import { startRecorder } from "@/lib/vistoria/media-client";

function microphone(rejectResume = false) {
  const track = Object.assign(new EventTarget(), { readyState: "live", stop: vi.fn() });
  const input = {
    onaudioprocess: null as ((event: AudioProcessingEvent) => void) | null,
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
  const getUserMedia = vi.fn(async () => ({
    getTracks: () => [track],
    getAudioTracks: () => [track],
  }));
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  const close = vi.fn(async () => {});
  class TestContext extends EventTarget {
    sampleRate = 16000;
    close = close;
    async resume() {
      if (rejectResume) throw new DOMException("Indisponível", "NotAllowedError");
    }
    createMediaStreamSource() {
      return { connect: vi.fn(), disconnect: vi.fn() };
    }
    createScriptProcessor() {
      return input;
    }
  }
  vi.stubGlobal("AudioContext", TestContext);
  return {
    track,
    getUserMedia,
    close,
    feed(samples: number) {
      input.onaudioprocess!({
        inputBuffer: { getChannelData: () => new Float32Array(samples).fill(0.25) },
      } as AudioProcessingEvent);
    },
  };
}
afterEach(() => vi.unstubAllGlobals());

it("salva WAVs sucessivos no mesmo stream e preserva a última fração após interrupção", async () => {
  const device = microphone();
  const interrupt = vi.fn();
  const recorder = await startRecorder(interrupt);
  device.feed(16000 * 60);
  const first = recorder.cutSegment()!;
  expect(first.seconds).toBe(60);
  expect(first.blob.size).toBe(44 + 16000 * 60 * 2);
  expect(recorder.level()).toBe(0.25);
  expect(device.track.stop).not.toHaveBeenCalled();
  device.feed(1600);
  device.track.dispatchEvent(new Event("ended"));
  expect(interrupt).toHaveBeenCalledOnce();
  const last = await recorder.stop();
  expect(last?.seconds).toBe(0.1);
  expect(last?.blob.size).toBe(44 + 3200);
  recorder.cancel();
  device.track.dispatchEvent(new Event("ended"));
  expect(interrupt).toHaveBeenCalledOnce();
  expect(device.getUserMedia).toHaveBeenCalledOnce();
  expect(device.track.stop).toHaveBeenCalledOnce();
  expect(device.close).toHaveBeenCalledOnce();
});

it("libera a trilha se o sistema não iniciar a cadeia de áudio", async () => {
  const device = microphone(true);
  await expect(startRecorder()).rejects.toThrow("Indisponível");
  expect(device.track.stop).toHaveBeenCalledOnce();
  expect(device.close).toHaveBeenCalledOnce();
});
