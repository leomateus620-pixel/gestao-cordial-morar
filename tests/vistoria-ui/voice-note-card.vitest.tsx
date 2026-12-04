import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { NoteRow } from "@/lib/vistoria/types";
import type { DraftView } from "@/lib/vistoria/draft-controller";
import { mergeDraft } from "@/lib/vistoria/draft-model";

const srv = vi.hoisted(() => ({ deleted: [] as string[] }));
const reviewDraft = vi.hoisted(() => ({
  view: undefined as DraftView | undefined,
  set: vi.fn(),
  flush: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  useServerFn: (fn: { kind?: string }) => async (a: { data: { noteId?: string } }) => {
    if (fn?.kind === "del") {
      srv.deleted.push(a.data.noteId!);
      return { ok: true, clientKey: "chave_relato_1", orphan: false };
    }
    return null;
  },
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ setQueryData: () => undefined, invalidateQueries: async () => undefined }),
  useQuery: () => ({}),
}));
vi.mock("@/lib/auth-mock", () => ({ useSession: () => ({ id: "u" }) }));
vi.mock("@/lib/vistoria/drafts", () => ({
  useDraftRow: (_k: string, note: NoteRow) => ({
    value: { ...note, ...reviewDraft.view?.entry.patch }, set: reviewDraft.set, view: reviewDraft.view,
  }),
  useDrafts: () => ({ controller: { flush: reviewDraft.flush }, pending: reviewDraft.view ? [reviewDraft.view] : [] }),
}));
vi.mock("@/lib/vistoria/vistoria.functions", () => ({ createNote: {}, signInspectionFiles: {}, updateItem: {}, updateNote: {}, registerMedia: {}, getInspection: {} }));
vi.mock("@/lib/vistoria/voice.functions", () => ({ transcribeNote: {}, deleteVoiceNote: { kind: "del" } }));
vi.mock("@/lib/vistoria/local-store", async (orig) => ({
  ...(await orig<typeof import("@/lib/vistoria/local-store")>()),
  removePending: async () => undefined,
}));
vi.mock("sonner", () => ({ toast: { success: () => undefined, error: () => undefined } }));

import { NoteCard } from "@/components/vistoria/notes-editor";

const base: NoteRow = {
  id: "n1", inspection_id: "i", room_id: "r", item_id: null, client_key: "chave_relato_1",
  source: "voz", audio_path: "i/r/chave_relato_1.wav", audio_seconds: 5, transcript_original: null,
  approved_text: null, suggestion: null, status: "pendente_transcricao", revision: 1,
  created_at: "2026-11-25T18:44:00Z", transcription_state: "pendente",
} as unknown as NoteRow;

function show(o: Partial<NoteRow> = {}, p: { voiceReady?: boolean; voiceAdmin?: boolean; readOnly?: boolean; onRerecord?: () => void; runner?: React.ComponentProps<typeof NoteCard>["runner"] } = {}) {
  return render(
    <NoteCard
      note={{ ...base, ...o } as NoteRow}
      items={[]}
      readOnly={p.readOnly ?? false}
      saver={{ run: async () => undefined } as never}
      runner={p.runner}
      voiceReady={p.voiceReady ?? true}
      voiceAdmin={p.voiceAdmin ?? false}
      onRerecord={p.onRerecord ?? (() => undefined)}
      currentCtx={{ current: null }}
      inspectionId="i"
    />,
  );
}
const future = () => new Date(Date.now() + 60_000).toISOString();
const past = () => new Date(Date.now() - 1000).toISOString();
afterEach(() => {
  cleanup();
  srv.deleted = [];
  reviewDraft.view = undefined;
  vi.clearAllMocks();
});

const editedNote = mergeDraft(undefined,
  { userId: "u", inspectionId: "i", roomId: "r", entity: "note", entityId: base.id },
  base, { approved_text: "Piso íntegro.\nPorta com trinco novo.", status: "transcrito" });

it.each(["persisting", "local", "sending", "error"] as const)(
  "aprova o texto editado quando o rascunho está em %s", (status) => {
    reviewDraft.view = { entry: editedNote, status };
    show({ transcript_original: "Piso íntegro.", status: "transcrito" });
    const approve = screen.getByRole("button", { name: "Aprovar relato" }) as HTMLButtonElement;
    expect(approve.disabled).toBe(false);
    fireEvent.click(approve);
    expect(reviewDraft.set).toHaveBeenCalledWith({ status: "revisado", approved_text: editedNote.patch.approved_text });
    expect(reviewDraft.flush).toHaveBeenCalledTimes(1);
  },
);

it("uma aprovação pendente aguarda confirmação e um conflito preserva a edição", () => {
  const entry = { ...editedNote, patch: { ...editedNote.patch, status: "revisado" } };
  reviewDraft.view = { entry, status: "local" };
  show({ status: "transcrito" });
  expect(screen.getByText("Aprovação aguardando envio.")).toBeTruthy();
  expect(screen.queryByText("Revisado")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Aprovar relato" }));
  expect(reviewDraft.set).not.toHaveBeenCalled();
  cleanup();
  reviewDraft.view = { entry, status: "conflict", error: "O texto mudou em outra tela." };
  show({ status: "transcrito" });
  expect(screen.getByRole("alert").textContent).toContain("O texto mudou em outra tela.");
  expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(entry.patch.approved_text);
  fireEvent.click(screen.getByRole("button", { name: "Aprovar relato" }));
  expect(reviewDraft.set).not.toHaveBeenCalled();
});

describe("card do relato de voz", () => {
  it("pendente, inclusive nota antiga com estado NULL", () => {
    show();
    expect(screen.getByText("Aguardando transcrição")).toBeTruthy();
    cleanup();
    show({ transcription_state: null });
    expect(screen.getByText("Aguardando transcrição")).toBeTruthy();
  });
  it("transcrevendo sem botão de repetir", () => {
    show({ transcription_state: "transcrevendo", transcription_lease_until: future() });
    expect(screen.getByText("Transcrevendo…")).toBeTruthy();
    expect(screen.queryByText("Tentar de novo")).toBeNull();
  });
  it("reserva vencida mostra interrompida com Tentar de novo", () => {
    show({ transcription_state: "transcrevendo", transcription_lease_until: past() });
    expect(screen.getByText("A transcrição foi interrompida.")).toBeTruthy();
    expect(screen.getByText("Tentar de novo")).toBeTruthy();
  });
  it("falhou mostra o motivo", () => {
    show({ transcription_state: "falhou", transcription_error: "serviço ocupado no momento." });
    expect(screen.getByText("Não foi possível transcrever: serviço ocupado no momento.")).toBeTruthy();
  });
  it("desligada: corretor sem detalhe, administrador com detalhe", () => {
    show({}, { voiceReady: false });
    expect(screen.getByText("Transcrição indisponível no momento. O áudio está salvo.")).toBeTruthy();
    cleanup();
    show({}, { voiceReady: false, voiceAdmin: true });
    expect(screen.getByText(/A transcrição está desligada no servidor\./)).toBeTruthy();
  });
  it("Excluir áudio pede confirmação, sem e com texto aprovado", async () => {
    show();
    fireEvent.click(screen.getByLabelText("Excluir este áudio"));
    expect(screen.getByText("Excluir este áudio? Esta ação não pode ser desfeita.")).toBeTruthy();
    expect(srv.deleted).toEqual([]);
    fireEvent.click(screen.getByText("Excluir"));
    await vi.waitFor(() => expect(srv.deleted).toEqual(["n1"]));
    cleanup();
    show({ approved_text: "Piso ok", status: "revisado" });
    fireEvent.click(screen.getByLabelText("Excluir este áudio"));
    expect(screen.getByText(/O texto aprovado deste relato também será removido/)).toBeTruthy();
  });
  it("Regravar avisa antes quando há texto aprovado; sem texto abre direto", () => {
    const re = vi.fn();
    show({ approved_text: "Piso ok", status: "revisado" }, { onRerecord: re });
    fireEvent.click(screen.getByLabelText("Regravar este áudio"));
    expect(re).not.toHaveBeenCalled();
    expect(screen.getByText(/Regravar substitui este áudio/)).toBeTruthy();
    fireEvent.click(screen.getAllByText("Regravar").at(-1)!);
    expect(re).toHaveBeenCalledTimes(1);
    cleanup();
    const re2 = vi.fn();
    show({}, { onRerecord: re2 });
    fireEvent.click(screen.getByLabelText("Regravar este áudio"));
    expect(re2).toHaveBeenCalledTimes(1);
  });
  it("somente leitura: sem Excluir, Regravar nem Tentar de novo", () => {
    show({ transcription_state: "falhou", transcription_error: "x." }, { readOnly: true });
    expect(screen.queryByLabelText("Excluir este áudio")).toBeNull();
    expect(screen.queryByLabelText("Regravar este áudio")).toBeNull();
    expect(screen.queryByText("Tentar de novo")).toBeNull();
  });
});

it("exibe a organização no mesmo cartão, entre o áudio e as ações de gravação", () => {
  show({ transcript_original: "O piso está bom.", status: "transcrito", transcription_state: "concluida",
    suggestion: { observacoes: [{ elemento: "Piso", estado: "bom", material: null, cor: null, avaria: null, local: null, teste: null }] } });
  const player = screen.getByRole("button", { name: "Ouvir áudio original" });
  const summary = screen.getByText("Transcrição organizada");
  const controls = screen.getByLabelText("Regravar este áudio");
  expect(player.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(summary.compareDocumentPosition(controls) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByText("Elemento: Piso; Estado relatado: bom")).toBeTruthy();
});

it("exibe as frases do original quando o organizador não trouxe observações", () => {
  show({ transcript_original: "O piso está bom. A porta está branca.", status: "transcrito" });
  const display = screen.getByRole("region", { name: "Transcrição" });
  expect(display.querySelector("p")?.textContent).toBe("O piso está bom.\nA porta está branca.");
});

it("mostra a pausa de comunicação e oferece a retomada manual", async () => {
  const retryNow = vi.fn().mockResolvedValue(null);
  show({}, { runner: { isRetryPaused: () => true, retryNow, forget: () => undefined } });
  expect(screen.getByText(/pausada após falhas/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
  await vi.waitFor(() => expect(retryNow).toHaveBeenCalledWith("n1"));
});
