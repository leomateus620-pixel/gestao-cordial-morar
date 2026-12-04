import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { NoteRow } from "@/lib/vistoria/types";
import { useTranscriptionRunner } from "@/lib/vistoria/use-inspection";

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  query: { setQueryData: vi.fn(), invalidateQueries: vi.fn() },
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => mocks.request }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => mocks.query }));
vi.mock("@/lib/auth-mock", () => ({ useSession: () => ({ id: "usuario" }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/vistoria/voice.functions", () => ({ deleteVoiceNote: {}, transcribeNote: {} }));
vi.mock("@/lib/vistoria/vistoria.functions", () => ({
  createNote: {},
  getInspection: {},
  registerMedia: {},
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("interrompe chamadas sem resposta, confere o banco e permite retomar o áudio salvo", async () => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
  const notes = [
    { id: "n1", source: "voz", audio_path: "i/r/arquivo.wav", status: "pendente_transcricao" },
  ] as NoteRow[];
  mocks.request.mockRejectedValue(new Error("Falha ao reservar"));
  const view = renderHook(() => useTranscriptionRunner("usuario", "i", notes, true, false));
  await act(async () => {});
  for (const delay of [2200, 4200, 60000]) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(delay);
    });
  }
  expect(mocks.request).toHaveBeenCalledTimes(3);
  expect(mocks.query.invalidateQueries).toHaveBeenCalledTimes(1);
  expect(view.result.current.isRetryPaused("n1")).toBe(true);
  const saved = {
    ...notes[0],
    transcript_original: "Relato recuperado.",
    transcription_state: "concluida",
  };
  mocks.request.mockResolvedValueOnce(saved);
  await act(async () => {
    expect(await view.result.current.retryNow("n1")).toEqual(saved);
  });
  expect(mocks.request).toHaveBeenLastCalledWith({ data: { noteId: "n1", manual: true } });
  expect(view.result.current.isRetryPaused("n1")).toBe(false);
});
