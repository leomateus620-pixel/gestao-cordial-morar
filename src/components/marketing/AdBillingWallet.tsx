import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUpRight, CreditCard, Landmark, RefreshCw, Wallet } from "lucide-react";
import { listAdBillingConnections, readAdBillingSnapshot } from "@/lib/ads/billing.functions";
import type { AdConnectionPublic } from "@/lib/ads/ads.functions";
import { useMarketingActions } from "@/hooks/useMarketingActions";
import { useSession } from "@/lib/auth-mock";
import { Button } from "@/components/ui/button";
import { googleMetricValue } from "./google-metrics";

const agencies = { cordial: "Cordial Imóveis", morar: "Morar Imóveis" } as const;
const platforms = { meta: "Meta Ads", google: "Google Ads" } as const;
const modes = {
  prepaid: "Pré-pagamento",
  postpaid: "Pós-pagamento",
  invoice: "Faturamento mensal",
  unknown: "Modalidade no provedor",
};
type Agency = keyof typeof agencies;
type Platform = keyof typeof platforms;

export function AdBillingWallet({
  agency,
  platform,
  allowedAgencies,
}: {
  allowedAgencies: Agency[];
  agency: Agency | "todas";
  platform?: string;
}) {
  const session = useSession();
  const load = useServerFn(listAdBillingConnections);
  const query = useQuery({
    queryKey: ["marketing", "billing-connections", session?.id, session?.perfil, allowedAgencies],
    queryFn: () => load(),
    enabled: allowedAgencies.length > 0,
    staleTime: 60_000,
    retry: false,
  });
  const agenciesVisible = allowedAgencies.filter((brand) => agency === "todas" || brand === agency);
  if (query.isLoading) return <p role="status">Consultando contas de anúncios…</p>;
  if (query.isError) return <p role="alert">Não foi possível consultar as contas da carteira.</p>;
  if (!agenciesVisible.length) return <p>Carteira indisponível para este perfil.</p>;
  const connections = query.data ?? [];
  const platformsVisible: readonly Platform[] =
    platform === "meta" || platform === "google" ? [platform] : (["meta", "google"] as const);
  return (
    <section className="marketing-wallet" aria-label="Carteira de anúncios">
      {agenciesVisible.map((brand) => (
        <section key={brand} className="marketing-wallet-group">
          <h2>{agencies[brand]}</h2>
          <div className="marketing-wallet-grid">
            {platformsVisible.map((provider) => {
              const scoped = connections.filter(
                (connection) =>
                  connection.imobiliaria === brand &&
                  connection.platform === provider &&
                  connection.id,
              );
              return scoped.length ? (
                scoped.map((connection) => (
                  <WalletAccount
                    key={connection.id}
                    agency={brand}
                    platform={provider}
                    connection={connection}
                  />
                ))
              ) : (
                <WalletAccount key={provider} agency={brand} platform={provider} />
              );
            })}
          </div>
        </section>
      ))}
    </section>
  );
}

function WalletAccount({
  agency,
  platform,
  connection,
}: {
  agency: Agency;
  platform: Platform;
  connection?: AdConnectionPublic;
}) {
  const session = useSession();
  const mayConfigure = useMarketingActions().can("manage_connection", agency);
  const read = useServerFn(readAdBillingSnapshot);
  const accountId = connection?.accountId?.replace(/^act_/, "");
  const verifiedIdentity = Boolean(accountId && /^\d{1,80}$/.test(accountId) && connection?.id);
  const query = useQuery({
    queryKey: [
      "marketing",
      "ad-billing",
      session?.id,
      session?.perfil,
      agency,
      platform,
      connection?.id,
      accountId,
    ],
    enabled: verifiedIdentity && connection?.status === "connected",
    queryFn: () =>
      read({ data: { agency, platform, connectionId: connection!.id!, accountId: accountId! } }),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const billing = query.data;
  const mode = billing?.mode ?? "unknown";
  const url =
    platform === "meta"
      ? `https://business.facebook.com/billing_hub/accounts/details/?asset_id=${accountId}`
      : "https://ads.google.com/aw/billing/summary";
  return (
    <article className="marketing-wallet-card">
      <header>
        <span className="marketing-wallet-icon" aria-hidden="true">
          <Wallet size={20} />
        </span>
        <div>
          <h3>{platforms[platform]}</h3>
          <p>
            {connection?.accountLabel ||
              (verifiedIdentity ? "Conta de anúncios" : "Conta sem vínculo")}
          </p>
        </div>
        {verifiedIdentity && <span className="marketing-account-id">{accountId}</span>}
      </header>
      {verifiedIdentity ? (
        <>
          <dl>
            <div>
              <dt>Modalidade</dt>
              <dd>
                {modes[mode]}
                {billing?.currency && ` · ${billing.currency}`}
              </dd>
            </div>
            <div>
              <dt>
                {mode === "postpaid"
                  ? "Valor a pagar"
                  : mode === "invoice"
                    ? "Limite do orçamento da conta"
                    : "Saldo disponível"}
              </dt>
              <dd className="marketing-wallet-value">
                {query.isLoading
                  ? "Consultando…"
                  : billing?.amountDue != null
                    ? googleMetricValue(billing.amountDue, billing.currency, true)
                    : billing?.accountBudget != null
                      ? googleMetricValue(billing.accountBudget, billing.currency, true)
                      : "Consultar no provedor"}
              </dd>
            </div>
          </dl>
          {platform === "google" && (
            <p>
              Use o ID {accountId} no Google Ads para consultar o saldo e adicionar fundos, quando
              disponíveis.
            </p>
          )}
          {connection?.status !== "connected" && (
            <p>O vínculo está indisponível. Um administrador pode revisá-lo em Integrações.</p>
          )}
          {(query.isError || billing?.state === "unavailable") && (
            <p role="status">O faturamento não pôde ser consultado pelo Gestão.</p>
          )}
          {billing?.checkedAt && (
            <p>
              Conta consultada em{" "}
              {new Date(billing.checkedAt).toLocaleString("pt-BR", {
                timeZone: "America/Sao_Paulo",
                dateStyle: "short",
                timeStyle: "short",
              })}
            </p>
          )}
          <footer>
            <Button asChild size="sm">
              <a href={url} target="_blank" rel="noopener noreferrer">
                <CreditCard size={16} />{" "}
                {mode === "prepaid" ? "Adicionar créditos" : "Abrir faturamento"}{" "}
                <ArrowUpRight size={15} />
              </a>
            </Button>
            {connection?.status === "connected" && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => void query.refetch()}
                disabled={query.isFetching}
                aria-label={`Atualizar carteira de ${platforms[platform]}`}
              >
                <RefreshCw size={16} />
              </Button>
            )}
          </footer>
        </>
      ) : mayConfigure ? (
        <footer>
          <Button asChild variant="outline" size="sm">
            <a href="/integracoes">
              <Landmark size={16} /> Vincular conta
            </a>
          </Button>
        </footer>
      ) : (
        <p>Um administrador pode vincular a conta em Integrações.</p>
      )}
    </article>
  );
}
