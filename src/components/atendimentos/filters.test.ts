import assert from "node:assert/strict";
import test from "node:test";
import { defaultAtendimentoFilters } from "@/hooks/useAttendances";
import {
  countActiveAtendimentoFilters,
  getActiveAtendimentoFilterChips,
} from "./AtendimentoFilters";

test("countActiveAtendimentoFilters counts fonteProspeccao when it is the only active filter", () => {
  assert.equal(countActiveAtendimentoFilters(defaultAtendimentoFilters), 0);

  const onlyFonte = {
    ...defaultAtendimentoFilters,
    fonteProspeccao: "nao_informado" as const,
  };
  assert.equal(countActiveAtendimentoFilters(onlyFonte), 1);

  const chips = getActiveAtendimentoFilterChips(onlyFonte, []);
  assert.equal(chips.length, 1);
  assert.equal(chips[0]?.key, "fonteProspeccao");
  assert.match(chips[0]?.label ?? "", /Prospecção/);
});

test("countActiveAtendimentoFilters counts combined filters accurately", () => {
  const combined = {
    ...defaultAtendimentoFilters,
    origem: "instagram" as const,
    fonteProspeccao: "lead_imobiliaria" as const,
    corretor: "broker-1",
    periodo: "ultimos_30" as const,
  };
  assert.equal(countActiveAtendimentoFilters(combined), 4);
  const chips = getActiveAtendimentoFilterChips(combined, [
    { id: "broker-1", nome: "Ana Ribeiro" },
  ]);
  assert.equal(chips.length, 4);
  assert.ok(chips.some((chip) => chip.label.includes("Ana Ribeiro")));
});
