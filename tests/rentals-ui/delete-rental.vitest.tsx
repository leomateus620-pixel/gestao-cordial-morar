import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  impact: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));
vi.mock("@tanstack/react-start", async (orig) => ({ ...(await orig<object>()), useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/rentals/rentals.functions", () => ({ getRentalContractDeletionImpact: h.impact }));
vi.mock("sonner", () => ({ toast: { error: h.toastError, success: h.toastSuccess } }));
vi.mock("@/components/alugueis/RentalEmissions", () => ({ RentalEmissions: () => null }));
vi.mock("@/components/alugueis/RentalNfseSection", () => ({ RentalNfseSection: () => null }));
vi.mock("@/components/alugueis/RentalDocuments", () => ({ RentalDocuments: () => null }));
vi.mock("@/components/alugueis/RentalContractGenerator", () => ({ RentalContractWorkflow: () => null }));
vi.mock("@/components/alugueis/RentalEntryInspection", () => ({ RentalEntryInspection: () => null }));
vi.mock("@/lib/auth-mock", () => ({ useSession: () => ({ id: "u", role: "secretaria", roles: ["secretaria"] }) }));

import { RentalExpandedDetails } from "@/components/alugueis/RentalExpandedDetails";
import type { RentalContractFull } from "@/types/rental";

const ts = "2026-01-01T00:00:00Z";
const contract = {
  id: "c1", propertyId: "p1", tenantId: "t1", valorMensal: 1400, garantiaTipo: "sem_garantia",
  dataInicio: "2026-11-24", dataFim: "2027-11-24", diaVencimento: 10, status: "ativo",
  paymentStatus: "em_dia", brand: "morar", createdAt: ts, updatedAt: ts,
  property: { id: "p1", apelido: "Casa", tipo: "casa", logradouro: "Rua José Bonifácio", numero: "1723", bairro: "Central", status: "alugado", brand: "morar", createdAt: ts, updatedAt: ts },
  tenant: { id: "t1", nome: "Ana", createdAt: ts, updatedAt: ts },
  tenants: [{ id: "t1", nome: "Ana", createdAt: ts, updatedAt: ts }],
  guarantees: [],
} as unknown as RentalContractFull;

const okImpact = { found: true, allowed: true, isAdmin: false, blocks: [], documents: 2, emissions: 1, openInspections: 1, signedInspections: 0, reasons: [] };

function mount(onDelete: (id: string, o: { confirmSignedInspection: boolean }) => Promise<unknown>, onOpenChange = vi.fn()) {
  const qc = new QueryClient();
  render(
    <QueryClientProvider client={qc}>
      <RentalExpandedDetails contract={contract} open onOpenChange={onOpenChange} onClose={vi.fn()} onRenew={vi.fn()}
        onMarkPaid={vi.fn()} onDelete={onDelete} competencia="2026-11" onCompetenciaChange={vi.fn()} />
    </QueryClientProvider>,
  );
}
const showDetails = () => fireEvent.click(screen.getByRole("tab", { name: "Detalhes" }));
const clickDelete = () => (showDetails(), fireEvent.click(screen.getAllByRole("button", { name: "Excluir" }).at(-1)!));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Excluir pasta de aluguel", () => {
  it("abre o diálogo com o que será removido e cancelar não exclui", async () => {
    h.impact.mockResolvedValue(okImpact);
    const onDelete = vi.fn();
    mount(onDelete);
    clickDelete();
    expect(await screen.findByText("2 documentos anexados")).toBeTruthy();
    expect(within(screen.getByRole("alertdialog")).getByText(/Rua José Bonifácio, 1723/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("mostra o motivo do bloqueio e não permite excluir", async () => {
    h.impact.mockResolvedValue({ ...okImpact, blocks: ["boleto"], reasons: ["Esta pasta possui boleto registrado, que é histórico permanente. Utilize Encerrar contrato."] });
    mount(vi.fn());
    clickDelete();
    expect(await screen.findByText(/boleto registrado/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Excluir pasta" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("erro do servidor vira aviso em português e os botões voltam a funcionar", async () => {
    h.impact.mockResolvedValue(okImpact);
    mount(() => Promise.reject(new Error("Você não tem permissão para excluir esta pasta.")));
    clickDelete();
    await screen.findByText("2 documentos anexados");
    fireEvent.click(screen.getByRole("button", { name: "Excluir pasta" }));
    await waitFor(() => expect(h.toastError).toHaveBeenCalledWith("Você não tem permissão para excluir esta pasta."));
    expect(h.toastSuccess).not.toHaveBeenCalled();
    expect((screen.getByRole("button", { name: "Excluir pasta" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("sucesso só depois da confirmação do servidor", async () => {
    h.impact.mockResolvedValue(okImpact);
    const onDelete = vi.fn().mockResolvedValue({ ok: true });
    mount(onDelete);
    clickDelete();
    await screen.findByText("2 documentos anexados");
    fireEvent.click(screen.getByRole("button", { name: "Excluir pasta" }));
    await waitFor(() => expect(h.toastSuccess).toHaveBeenCalled());
    expect(onDelete).toHaveBeenCalledWith("c1", { confirmSignedInspection: false });
  });

  it("falha em Encerrar também aparece como aviso", async () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <RentalExpandedDetails contract={contract} open onOpenChange={vi.fn()} onClose={() => Promise.reject(new TypeError("Failed to fetch"))}
          onRenew={vi.fn()} onMarkPaid={vi.fn()} onDelete={vi.fn()} competencia="2026-11" onCompetenciaChange={vi.fn()} />
      </QueryClientProvider>,
    );
    showDetails();
    fireEvent.click(screen.getAllByRole("button", { name: "Encerrar" }).at(-1)!);
    await waitFor(() => expect(h.toastError).toHaveBeenCalledWith("Não foi possível encerrar o contrato. Tente novamente."));
  });
});
