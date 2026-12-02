import test from "node:test";
import assert from "node:assert/strict";
import { agendaVisitSearch } from "./metrics";
import { agendaSearch, filtersFromSearch, parseAgendaSearch } from "../agenda/filters";

test("o atalho de visitas preserva o recorte e a alternância mantém os filtros comuns", () => {
  const now = new Date("2027-01-02T12:00:00-03:00");
  const period = agendaVisitSearch({ kind: "previous-month" }, now);
  assert.deepEqual(period, {
    tipo: "visita",
    status: "abertos",
    periodo: "personalizado",
    dataInicio: "2026-12-01",
    dataFim: "2026-12-31",
  });
  const filters = filtersFromSearch(
    parseAgendaSearch({
      ...period,
      corretorId: "corretor-1",
      imobiliaria: "morar",
      id: "compromisso",
    }),
    "cordial",
  );
  const photos = agendaSearch(filters, "fotos");
  assert.equal(photos.id, undefined);
  assert.equal(photos.tipo, undefined);
  assert.equal(photos.status, "abertos");
  assert.equal(photos.imobiliaria, "morar");
  assert.equal(photos.corretorId, "corretor-1");
  assert.equal(photos.dataFim, "2026-12-31");
  assert.equal(agendaSearch(filters, "geral").tipo, "visita");
  assert.equal(filtersFromSearch(parseAgendaSearch({}), "cordial").imobiliaria, "cordial");
  assert.equal(parseAgendaSearch({ periodo: "inválido", status: "inexistente" }).status, undefined);
});
