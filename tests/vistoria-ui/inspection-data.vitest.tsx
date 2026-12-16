import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { InspectionKeys } from "@/components/vistoria/inspection-keys";
import { InspectionReport } from "@/components/vistoria/inspection-report";
import { defaultReport, type ReportData } from "@/lib/vistoria/report";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("mantém o excesso visível para correção e limpa o erro ao voltar ao limite", () => {
  function Form() {
    const [value, set] = useState([{ descricao: "x".repeat(4001), quantidade: 1 }]);
    return <InspectionKeys value={value} onChange={set} />;
  }
  render(<Form />);
  const field = screen.getByLabelText("Descrição da chave ou controle 1") as HTMLTextAreaElement;
  expect(field.value.length).toBe(4001);
  expect(screen.getByRole("alert").textContent).toContain("item 1");
  fireEvent.change(field, { target: { value: "y".repeat(4000) } });
  expect(screen.getByText("4000/4000 caracteres")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("edita, inclui e remove tópicos sem alterar o modelo de outras vistorias", () => {
  function Form() {
    const [report, set] = useState<ReportData>(defaultReport());
    return <InspectionReport value={report} onChange={set} readOnly={false} />;
  }
  render(<Form />);
  expect(screen.getAllByLabelText(/Título do tópico/)).toHaveLength(6);
  fireEvent.click(screen.getByText("Adicionar tópico"));
  for (const [label, value] of [
    ["Título", "Portão"],
    ["Descrição", "Pintura descascada"],
    ["Observações", "Sem controle"],
  ]) {
    fireEvent.change(screen.getByLabelText(label + " do tópico 7"), { target: { value } });
    expect(screen.getByDisplayValue(value)).toBeTruthy();
  }
  vi.stubGlobal("confirm", () => true);
  fireEvent.click(screen.getByLabelText("Remover tópico 1"));
  expect(screen.queryByDisplayValue("Pintura")).toBeNull();
  expect(screen.getByDisplayValue("Portão")).toBeTruthy();
  expect(defaultReport().topics[0].title).toBe("Pintura");
});
