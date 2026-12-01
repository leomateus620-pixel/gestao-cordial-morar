import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { ArrowRight, Cable, Search } from "lucide-react";
import { SectionHeader } from "@/components/section-header";
import { GoogleCalendarCard } from "@/components/configuracoes/GoogleCalendarCard";
import { GoogleDriveCard } from "@/components/configuracoes/GoogleDriveCard";
import { PropertyDriveRootCard } from "@/components/configuracoes/PropertyDriveRootCard";
import { PushDiagnosticsCard } from "@/components/notifications/PushDiagnosticsCard";
import { PushDeliveryHealthCard } from "@/components/notifications/PushDeliveryHealthCard";
import { AssistantAdminPanel } from "@/components/configuracoes/AssistantAdminPanel";
import { RentalInsurersSettings } from "@/components/configuracoes/RentalInsurersSettings";
import { BillingAccountsSettings } from "@/components/configuracoes/BillingAccountsSettings";
import { useSession } from "@/lib/auth-mock";
import { isAdminUser } from "@/lib/access-control";

export const Route = createFileRoute("/_app/configuracoes")({
  beforeLoad: () => {
    throw redirect({
      to: "/painel-administrativo",
      search: { contexto: "sistema", area: "exibicao" },
    });
  },
});

export function SystemSettings() {
  const session = useSession();
  const isAdmin = isAdminUser(session);
  return (
    <>
      <p className="mb-4 text-sm text-muted-foreground">
        Estas opções afetam o Gestão Cordial. Contas conectadas exibem o próprio escopo em cada
        integração.
      </p>
      {isAdmin && (
        <section className="mb-5">
          <SectionHeader title="Ferramentas administrativas" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Link
              to="/busca"
              search={{ q: "" }}
              className="group flex items-center gap-4 rounded-xl border bg-card p-4 transition hover:border-primary/35 hover:bg-primary/5"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <Search className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Busca global</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Encontre registros em todo o sistema
                </span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
            </Link>

            <Link
              to="/integracoes"
              className="group flex items-center gap-4 rounded-xl border bg-card p-4 transition hover:border-primary/35 hover:bg-primary/5"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <Cable className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Integrações</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Conectores, sincronizações e NFS-e
                </span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
            </Link>
          </div>
        </section>
      )}

      {isAdmin && <AssistantAdminPanel />}
      {isAdmin && <BillingAccountsSettings />}
      <section className="mb-5">
        <SectionHeader title="Integrações" />
        <div className="space-y-3">
          <GoogleCalendarCard />
          <GoogleDriveCard />
          <PropertyDriveRootCard />
          <PushDiagnosticsCard />
          {isAdmin && <PushDeliveryHealthCard />}
        </div>
      </section>

      <section className="mb-5">
        <SectionHeader title="Seguradoras parceiras" />
        <p className="mb-2 text-sm text-muted-foreground">
          A lista e as cláusulas são compartilhadas na emissão de contratos de aluguel.
        </p>
        <RentalInsurersSettings canEdit={isAdmin || session?.perfil === "secretaria"} />
      </section>
    </>
  );
}
