import { beforeEach, expect, it, vi } from "vitest";
import { readAssignmentDates } from "../../src/lib/attendances/assignment-dates.server";

const current = { id: "a", corretor_id: "corretor" };
const unassigned = { id: "b", corretor_id: null };
const other = { id: "c", corretor_id: "outro" };
const request = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "https://fixture.invalid");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fixture");
  vi.stubGlobal("fetch", request.mockReset());
});

it("lê só as datas da atribuição vigente nos atendimentos já autorizados, inclusive após reatribuições", async () => {
  const assigned = "2026-12-14T14:00:00Z";
  const older = "2026-08-01T09:00:00Z";
  const records = [
    { id: "4", attendance_id: "c", broker_id: "antigo", assigned_at: assigned },
    { id: "3", attendance_id: "a", broker_id: "corretor", assigned_at: assigned },
    { id: "2", attendance_id: "a", broker_id: "corretor", assigned_at: older },
    { id: "1", attendance_id: "c", broker_id: "outro", assigned_at: older },
  ];
  request.mockImplementation(async (url) => {
    const query = new URL(String(url)).searchParams;
    expect(query.get("select")).toBe("id,attendance_id,broker_id,assigned_at");
    expect(query.get("attendance_id")).toBe("in.(a,c)");
    expect(query.get("superseded_at")).toBe("is.null");
    expect(query.get("cancelled_at")).toBe("is.null");
    expect(query.get("status")).toBe("in.(pending_open,opened)");
    expect(query.get("order")).toBe("assigned_at.desc,id.desc");
    const offset = Number(query.get("offset"));
    return Response.json(records.slice(offset, offset + 2), {
      headers: { "content-range": offset === 0 ? "0-1/4" : "2-3/4" },
    });
  });
  const dates = await readAssignmentDates([current, unassigned, other]);
  expect(request).toHaveBeenCalledTimes(2);
  expect(Object.fromEntries(dates)).toEqual({ a: assigned, c: older });
});

it("não consulta a tabela privada para uma carteira sem responsáveis", async () => {
  expect((await readAssignmentDates([unassigned])).size).toBe(0);
  expect(request).not.toHaveBeenCalled();
});

it("não aceita uma lista parcial de encaminhamentos como se estivesse completa", async () => {
  request.mockResolvedValue(Response.json([], { headers: { "content-range": "*/1" } }));
  await expect(readAssignmentDates([current])).rejects.toThrow(/incompleta/);
});

it("não expõe erros internos da consulta privilegiada", async () => {
  request.mockResolvedValue(Response.json({ message: "erro privado" }, { status: 403 }));
  await expect(readAssignmentDates([current])).rejects.toThrow(
    "Não foi possível conferir os encaminhamentos. Tente novamente.",
  );
});
