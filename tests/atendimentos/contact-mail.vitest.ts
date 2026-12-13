import { vi, test, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { Route } from "../../src/routes/lovable/email/queue/process";
const state = vi.hoisted(() => ({ client: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: state.client }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (config: unknown) => config }));
type Runner = { server: { handlers: { POST: (ctx: { request: Request }) => Promise<Response> } } };
const run = (token = "local") =>
  (Route as unknown as Runner).server.handlers.POST({
    request: new Request("http://localhost/fila", {
      method: "POST",
      headers: { authorization: "Bearer " + token },
    }),
  });
const endpoint = "https://test.invalid/isolated-transport";
beforeEach(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://test.invalid");
  vi.stubEnv("LOVABLE_SEND_URL", endpoint);
  vi.stubEnv("LOVABLE_API_KEY", "isolated");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "local");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("HTTP externo bloqueado")));
});
function queue() {
  const calls: string[] = [],
    log: string[] = [];
  const event = randomUUID(),
    key = "customer_recontact:" + event + ":" + randomUUID();
  const msg = {
    msg_id: 1,
    read_ct: 1,
    message: {
      message_id: event,
      idempotency_key: key,
      label: "broker-recontact",
      to: "fixture@example.invalid",
      subject: "Novo contato no atendimento",
      text: "Acesse o Gestão Cordial.",
    },
  };
  const flags = { allow: true, gateError: false, success: true };
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    calls.push(name);
    switch (name) {
      case "queue_attendance_contact_emails":
        return { data: 1 };
      case "read_email_batch":
        return { data: args.queue_name === "auth_emails" ? [] : [msg] };
      case "attendance_contact_email_allowed":
        return { data: flags.allow, error: flags.gateError ? { code: "timeout" } : null };
      case "move_to_dlq":
      case "delete_email":
        return {};
      default:
        throw Error("Unexpected command " + name);
    }
  });
  const from = (table: string) => ({
    insert: async (row: { status: string }) => {
      expect(table).toBe("email_send_log");
      log.push(row.status);
      return {};
    },
    select: () => ({
      single: async () => ({ data: {} }),
      in: () => ({
        eq: async () => ({
          data: log.filter((x) => x === "failed").map(() => ({ message_id: event })),
        }),
      }),
      eq: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: log.includes("sent") ? { id: event } : null }),
        }),
      }),
    }),
  });
  state.client.mockReturnValue({ from, rpc });
  // Exercise the installed email-js serializer with an in-process transport. No socket.
  const dispatch = vi.fn(async (url: string, init: RequestInit) => {
    expect(url).toBe(endpoint);
    expect(new Headers(init.headers).get("Idempotency-Key")).toBe(key);
    expect(JSON.parse(String(init.body))).toMatchObject(msg.message);
    calls.push("send");
    return Response.json({ success: flags.success });
  });
  vi.stubGlobal("fetch", dispatch);
  return { calls, log, rpc, dispatch, flags, event };
}
test("recusa chamadores sem a credencial do worker antes de ler a fila", async () => {
  const { calls } = queue();
  expect((await run("nenhum")).status).toBe(403);
  expect(calls).toEqual([]);
});
test("revalida o par evento e destinatário e interrompe aviso revogado", async () => {
  const { flags, dispatch, log, rpc, event, calls } = queue();
  flags.allow = false;
  await run();
  expect(rpc).toHaveBeenCalledWith("attendance_contact_email_allowed", {
    p_event: event,
    p_email: "fixture@example.invalid",
  });
  expect(dispatch).not.toHaveBeenCalled();
  expect(log).toEqual(["suppressed"]);
  expect(calls.at(-1)).toBe("delete_email");
});
test("erro de permissão temporário falha fechado e respeita o teto de tentativas", async () => {
  const { flags, dispatch, log, calls } = queue();
  flags.gateError = true;
  for (let i = 0; i < 6; i++) await run();
  expect(log).toEqual(["failed", "failed", "failed", "failed", "failed", "dlq"]);
  expect(dispatch).not.toHaveBeenCalled();
  expect(calls.at(-1)).toBe("move_to_dlq");
});
test("2xx sem confirmação volta à fila com a mesma chave. Confirmação positiva impede repetição", async () => {
  const { flags, dispatch, log, calls } = queue();
  flags.success = false;
  await run();
  expect(log).toEqual(["failed"]);
  expect(calls).not.toContain("delete_email");
  flags.success = true;
  await run();
  await run();
  expect(log).toEqual(["failed", "sent"]);
  expect(dispatch).toHaveBeenCalledTimes(2);
  expect(calls.filter((s) => s === "attendance_contact_email_allowed")).toHaveLength(2);
  expect(calls.at(-1)).toBe("delete_email");
});
