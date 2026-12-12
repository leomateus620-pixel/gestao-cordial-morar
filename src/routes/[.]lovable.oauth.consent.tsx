import { CordialBotBrand } from "@/components/brand/CordialBotBrand";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";

type OAuthDetails = {
  client?: { id?: string; name?: string } | null;
  assistantDelegation?: boolean;
  redirect_url?: string;
  redirect_to?: string;
};
type OAuthResult = {
  data: { redirect_url?: string; redirect_to?: string } | null;
  error: { message: string } | null;
};
type OAuthApi = {
  getAuthorizationDetails(
    id: string,
  ): Promise<{ data: OAuthDetails | null; error: { message: string } | null }>;
  approveAuthorization(id: string): Promise<OAuthResult>;
  denyAuthorization(id: string): Promise<OAuthResult>;
};
// Only the consent route needs the authentication SDK.
async function oauth() {
  const { supabase } = await import("@/integrations/supabase/client");
  return (supabase.auth as unknown as { oauth: OAuthApi }).oauth;
}

export const Route = createFileRoute("/.lovable/oauth/consent")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Autorizar acesso — Gestão Cordial" },
      {
        name: "description",
        content: "Autorize um assistente a consultar seus dados no Gestão Cordial.",
      },
      { property: "og:title", content: "Autorizar acesso — Gestão Cordial" },
      {
        property: "og:description",
        content: "Autorize um assistente a consultar seus dados no Gestão Cordial.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>) => ({
    authorization_id: typeof s.authorization_id === "string" ? s.authorization_id : "",
  }),
  beforeLoad: async ({ search, location }) => {
    if (!search.authorization_id) throw new Error("Pedido de autorização sem identificador.");
    const { supabase } = await import("@/integrations/supabase/client");
    const { data } = await supabase.auth.getSession();
    const next = location.pathname + location.searchStr;
    if (!data.session) throw redirect({ to: "/login", search: { next } });
  },
  loader: async ({ location }) => {
    const id = new URLSearchParams(location.search).get("authorization_id")!;
    const { data, error } = await (await oauth()).getAuthorizationDetails(id);
    if (error) throw new Error(error.message);
    const immediate = data?.redirect_url ?? data?.redirect_to;
    if (immediate && !data?.client) throw redirect({ href: immediate });
    const { getAssistantOAuthClient } = await import("@/lib/agent/delegation.functions");
    const configured = await getAssistantOAuthClient().catch(() => ({ clientId: null }));
    return data
      ? {
          ...data,
          assistantDelegation: Boolean(
            configured.clientId && data.client?.id === configured.clientId,
          ),
        }
      : data;
  },
  component: Consent,
  errorComponent: ({ error }) => (
    <main className="grid min-h-screen place-items-center p-6 text-sm">
      Não foi possível carregar este pedido de autorização:{" "}
      {error instanceof Error ? error.message : String(error)}
    </main>
  ),
});

function Consent() {
  const details = Route.useLoaderData();
  const { authorization_id } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = details?.client?.name ?? "Um aplicativo";

  async function decide(approve: boolean) {
    setBusy(true);
    setError(null);
    const { data, error } = approve
      ? await (await oauth()).approveAuthorization(authorization_id)
      : await (await oauth()).denyAuthorization(authorization_id);
    if (error) {
      setBusy(false);
      setError(error.message);
      return;
    }
    const target = data?.redirect_url ?? data?.redirect_to;
    if (!target) {
      setBusy(false);
      setError("O servidor não devolveu o endereço de retorno.");
      return;
    }
    window.location.href = target;
  }

  return (
    <main className="grid min-h-screen place-items-center bg-background p-6">
      <section className="glass-panel w-full max-w-md space-y-4 rounded-3xl p-6">
        <CordialBotBrand />
        <h1 className="text-lg font-semibold">{name} quer acessar sua conta</h1>
        <p className="text-sm text-muted-foreground">
          {details?.assistantDelegation
            ? "Você autoriza o Cordial Bot a renovar seu acesso para executar as rotinas de consulta que confirmar, mesmo com o app fechado. Ele mantém suas permissões atuais, avisa somente você e não envia mensagens a clientes. Você pode pausar as rotinas ou revogar esta autorização no Cordial Bot."
            : "Ele poderá consultar dados e preparar propostas dentro das suas permissões no Gestão. Qualquer alteração exige sua confirmação no Cordial Bot."}
        </p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <Button disabled={busy} onClick={() => decide(true)}>
            Autorizar
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => decide(false)}>
            Recusar
          </Button>
        </div>
      </section>
    </main>
  );
}
