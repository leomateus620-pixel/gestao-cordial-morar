import { describe, expect, it } from "vitest";
import { normalizeCalendarDate } from "./calendar-date";
import { rentalWorkspaceSchema, templateOptionsSchema } from "./contract-workflow";
import { friendlyWorkflowError } from "./workflow-errors";

describe("normalizeCalendarDate", () => {
  it.each([
    ["2024-05-15", "2024-05-15"],
    ["2024-05-15T00:00:00.000Z", "2024-05-15"],
    ["2024-05-15T23:30:00-03:00", "2024-05-15"],
    ["2024-05-15T00:00:00.000+00:00", "2024-05-15"],
    ["2024-05-15T09:30", "2024-05-15"],
    ["15/05/2024", "2024-05-15"],
    ["15/05/2024 14:20", "2024-05-15"],
    ["  29/02/2024  ", "2024-02-29"],
  ])("%s → %s", (input, expected) => expect(normalizeCalendarDate(input)).toBe(expected));

  it.each(["", "   ", null, undefined])("vazio (%j) vira omisso", (v) =>
    expect(normalizeCalendarDate(v)).toBeUndefined(),
  );

  it.each(["31/02/2024", "2024-13-01", "2023-02-29", "amanhã", "2024-05-15 texto", "15-05-2024"])(
    "rejeita %s",
    (v) => expect(normalizeCalendarDate(v)).toBeNull(),
  );
});

describe("schemas", () => {
  it("templateOptionsSchema aceita formatos longos e grava AAAA-MM-DD", () => {
    for (const v of ["2024-05-15T00:00:00.000Z", "2024-05-15T00:00", "15/05/2024", "2024-05-15"])
      expect(templateOptionsSchema.parse({ signedOn: v }).signedOn).toBe("2024-05-15");
  });

  it("signedOn vazio não gera too_big e fica omisso", () => {
    expect(templateOptionsSchema.parse({ signedOn: "" })).toEqual({});
    expect(templateOptionsSchema.parse({})).toEqual({});
  });

  it("texto longo que não é data falha e o erro é traduzido para a aba Contrato", () => {
    const result = templateOptionsSchema.safeParse({ signedOn: "data qualquer muito longa" });
    expect(result.success).toBe(false);
    const message = friendlyWorkflowError(result.error, "salvar");
    expect(message).toContain("Data prevista para assinatura");
    expect(message).toContain("aba Contrato");
    expect(message).not.toContain('"code"');
  });

  it("rentalWorkspaceSchema normaliza início, fim e assinatura de pasta antiga", () => {
    const base = {
      brand: "cordial",
      property: {
        data: { apelido: "Casa", tipo: "casa", logradouro: "Rua A", status: "alugado", brand: "cordial" },
      },
      tenants: [{ data: { nome: "Ana", telefone: "1" } }],
      guarantees: [],
      valorMensal: 1000,
      diaVencimento: 10,
      status: "ativo",
    };
    const parsed = rentalWorkspaceSchema.parse({
      ...base,
      dataInicio: "15/05/2024",
      dataFim: "2025-05-15T00:00:00.000Z",
      template: { signedOn: "2024-05-10T12:00:00-03:00" },
    });
    expect(parsed.dataInicio).toBe("2024-05-15");
    expect(parsed.dataFim).toBe("2025-05-15");
    expect(parsed.template.signedOn).toBe("2024-05-10");
    expect(rentalWorkspaceSchema.parse({ ...base, dataInicio: "", dataFim: "", template: {} }).dataInicio).toBe("");

    const bad = rentalWorkspaceSchema.safeParse({ ...base, dataInicio: "31/02/2024", dataFim: "", template: {} });
    expect(bad.success).toBe(false);
    expect(friendlyWorkflowError(bad.error, "salvar")).toBe(
      "Data de início inválida. Corrija na aba Dados da locação.",
    );
  });
});

describe("mensagem amigável", () => {
  it("traduz o JSON cru do Zod visto no rodapé", () => {
    const raw =
      '[{"origin":"string","code":"too_big","maximum":10,"inclusive":true,"path":["signedOn"],"message":"Too big: expected string to have <=10 characters"}]';
    expect(friendlyWorkflowError(new Error(raw), "salvar")).toBe(
      "Data prevista para assinatura inválida. Corrija na aba Contrato.",
    );
    expect(friendlyWorkflowError(new Error(raw.replace('["signedOn"]', '["template","signedOn"]')), "salvar")).toContain(
      "aba Contrato",
    );
    expect(friendlyWorkflowError(new Error(raw.replace('["signedOn"]', '["dataFim"]')), "salvar")).toBe(
      "Data de fim inválida. Corrija na aba Dados da locação.",
    );
  });

  it("mensagens próprias em português continuam iguais", () => {
    expect(friendlyWorkflowError(new Error("Informe o fiador."), "salvar")).toBe("Informe o fiador.");
  });
});
