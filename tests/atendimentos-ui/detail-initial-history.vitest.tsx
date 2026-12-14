import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const calls = vi.hoisted(() => ({ firstOpen: 0 }));
vi.mock("@/lib/attendances/attendances.functions", () => ({
  listAttendanceHistory: async () => [],
  addAttendanceNote: async () => ({}),
}));
vi.mock("@/lib/attendances/assignments.functions", () => ({
  markAttendanceFirstOpened: async () => {
    calls.firstOpen += 1;
    return {};
  },
}));
vi.mock("@/lib/auth-mock", () => ({
  useSession: () => ({ id: "u1", role: "corretor", roles: ["corretor"] }),
}));

import { AtendimentoDetailDrawer } from "@/components/atendimentos/AtendimentoDetailDrawer";
import { AttendanceReadOnlyContext } from "@/components/atendimentos/attendance-read-only";
import type { Atendimento } from "@/types/atendimento";

const CONVERSA = "Cliente fictício: olá\nCorretor fictício: bom dia";
const base = {
  id: "a1",
  nome: "Cliente Teste",
  telefone: "47900000000",
  contatoPreferencial: "whatsapp",
  origem: "site",
  imobiliaria: "cordial",
  finalidade: "compra",
  tipoImovel: "casa",
  prioridade: "media",
  status: "novo",
  pipelineStage: "primeiro_contato",
  historico: [],
  criadoEm: "2026-11-01T00:00:00Z",
  atualizadoEm: "2026-11-01T00:00:00Z",
} as unknown as Atendimento;

function renderDrawer(a: Atendimento, readOnly: boolean) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const noop = () => {};
  return render(
    <QueryClientProvider client={qc}>
      <AttendanceReadOnlyContext.Provider value={readOnly}>
        <AtendimentoDetailDrawer
          atendimento={a}
          open
          onOpenChange={noop}
          onStageChange={noop}
          onAction={noop}
          onEdit={noop}
          onConvert={noop}
          onRegisterProposal={noop}
          onCloseAttendance={noop}
        />
      </AttendanceReadOnlyContext.Provider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  calls.firstOpen = 0;
});

describe("conversa do primeiro contato na ficha", () => {
  it("destaca a data original de cadastro em Brasília mesmo após transferência", async () => {
    renderDrawer({ ...base, encaminhadoEm: "2026-12-14T12:35:00Z" }, true);
    const date = await screen.findByText("Cadastrado em 31/10/2026 às 21:00");
    expect(date.getAttribute("datetime")).toBe(base.criadoEm);
    expect(calls.firstOpen).toBe(0);
  });

  it("perfil consulta vê a conversa completa e nenhuma ação de escrita", async () => {
    renderDrawer({ ...base, historicoInicial: CONVERSA }, true);
    const sec = await screen.findByRole("region", { name: "Conversa do primeiro contato" });
    expect(sec.querySelector("p.whitespace-pre-wrap")?.textContent).toBe(CONVERSA);
    expect(screen.getByText(/Histórico estruturado/)).toBeTruthy();
    expect(screen.queryByText("Editar atendimento")).toBeNull();
    expect(screen.queryByText("Ações do atendimento")).toBeNull();
    expect(calls.firstOpen).toBe(0);
  });

  it("sem texto (vazio ou espaços) a seção não aparece", async () => {
    for (const h of [undefined, "   "]) {
      renderDrawer({ ...base, historicoInicial: h }, true);
      await screen.findByText(/Histórico estruturado/);
      expect(screen.queryByText("Conversa do primeiro contato")).toBeNull();
      cleanup();
    }
  });

  it("quem edita vê a conversa e mantém Editar atendimento", async () => {
    renderDrawer({ ...base, historicoInicial: CONVERSA }, false);
    await screen.findByRole("region", { name: "Conversa do primeiro contato" });
    expect(screen.getAllByText("Editar atendimento").length).toBeGreaterThan(0);
  });
});
