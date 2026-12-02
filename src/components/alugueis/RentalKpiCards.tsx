import {
  AlertTriangle,
  CalendarClock,
  Clock,
  FileSignature,
  House,
  Percent,
  PiggyBank,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { brl } from "@/lib/format";
import type { RentalKpis } from "@/types/rental";

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value?: string | number;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-border/70 bg-card px-3 py-2.5">
      <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon aria-hidden className="size-3.5 shrink-0 text-primary" />
        {label}
      </dt>
      <dd className="mt-1 break-words font-display text-lg font-semibold leading-tight tabular-nums">
        {value ?? "—"}
      </dd>
    </div>
  );
}
export function RentalKpiCards({
  kpis: k,
  canViewFinancialInsights,
}: {
  kpis?: RentalKpis;
  canViewFinancialInsights: boolean;
}) {
  return (
    <div className="space-y-3">
      <section aria-label="Carteira de contratos">
        <h2 className="mb-1.5 text-xs font-semibold text-muted-foreground">
          Carteira de contratos
        </h2>
        <dl className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
          <Metric icon={FileSignature} label="Contratos ativos" value={k?.contratosAtivos} />
          <Metric icon={Clock} label="Aguardando assinatura" value={k?.contratosPendentes} />
          <Metric icon={CalendarClock} label="Vencendo em 30 dias" value={k?.vencendoEm30} />
          <Metric icon={AlertTriangle} label="Pagamentos em atraso" value={k?.atrasos} />
          <Metric
            icon={House}
            label="Imóveis disponíveis na carteira geral"
            value={k?.imoveisDisponiveis}
          />
        </dl>
      </section>
      {canViewFinancialInsights && (
        <section
          aria-label="Valores dos contratos ativos"
          className="rounded-xl border border-primary/15 bg-primary/5 p-3"
        >
          <h2 className="mb-2 text-xs font-semibold text-primary">Valores dos contratos ativos</h2>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Metric
              icon={Wallet}
              label="Receita mensal contratada"
              value={k && brl(k.receitaMensalAtiva, { compact: true })}
            />
            <Metric
              icon={PiggyBank}
              label="Comissão mensal contratada"
              value={k && brl(k.comissaoMensalAtiva, { compact: true })}
            />
            <Metric
              icon={Percent}
              label="Comissão média"
              value={
                k &&
                k.comissaoPercentualMedio.toLocaleString("pt-BR", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                }) + "%"
              }
            />
          </dl>
        </section>
      )}
    </div>
  );
}
