import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { NotificationExperienceProvider } from "@/components/notifications/NotificationExperienceProvider";
import { attendanceListQueryKey } from "@/lib/atendimentos/query-cache";

const inbox = vi.hoisted(() => ({
  receive: (_id: string) => {},
  items: [] as { id: string; type: string; createdAt: string }[],
}));
vi.mock("@/hooks/useRealtimeNotifications", () => ({
  useRealtimeNotifications: (receive: typeof inbox.receive) => {
    inbox.receive = receive;
  },
}));
vi.mock("@/lib/auth-mock", () => ({
  useSession: () => ({ id: "responsavel", perfil: "corretor" }),
}));
vi.mock("@/store/app-store", () => ({ useApp: () => "todas" }));
vi.mock("@/components/notifications/PushPermissionPrompt", () => ({
  PushPermissionPrompt: () => null,
}));
vi.mock("@/lib/push/firebase-config", () => ({ isPushConfigured: () => false }));
vi.mock("@/lib/push/push-client", () => ({ enablePush: vi.fn() }));
vi.mock("@/lib/notifications/notifications.functions", () => ({
  notificationsQueryKey: (id: string) => ["notifications", "mine", id],
  notificationSummaryQueryKey: (id: string) => ["notifications", "summary", id],
  getMyNotificationSummary: async () => ({ unreadTotal: 0 }),
  listMyNotifications: async () => ({ items: inbox.items, nextCursor: null }),
}));

afterEach(cleanup);

it("dois encaminhamentos no mesmo lote atualizam uma vez a lista aberta do destinatário", async () => {
  const client = new QueryClient();
  const key = attendanceListQueryKey("responsavel");
  const other = attendanceListQueryKey("outra-pessoa");
  client.setQueryData(key, ["Anterior"]);
  client.setQueryData(other, []);
  const load = vi.fn(async () => ["Novo", "Anterior"]);
  function Portfolio() {
    const { data } = useQuery({ queryKey: key, queryFn: load, staleTime: Infinity });
    return <span>{data?.join(", ")}</span>;
  }
  render(
    <QueryClientProvider client={client}>
      <NotificationExperienceProvider>
        <Portfolio />
      </NotificationExperienceProvider>
    </QueryClientProvider>,
  );
  await screen.findByText("Anterior");
  inbox.items = ["n1", "n2"].map((id) => ({
    id,
    type: "atendimento_atribuido",
    createdAt: "2026-12-14T12:30:00Z",
  }));
  inbox.receive("n1");
  inbox.receive("n2");
  await screen.findByText("Novo, Anterior");
  expect(load).toHaveBeenCalledTimes(1);
  expect(client.getQueryState(other)?.isInvalidated).toBe(false);
});
