import {
  CalendarClock,
  ChevronRight,
  FileText,
  MapPin,
  Receipt,
  UserRound,
  Wallet,
} from "lucide-react";
import { brl } from "@/lib/format";
import { formatRentalDate } from "@/lib/rentals/rental-detail.utils";
import type { RentalContractFull } from "@/types/rental";
import type { CompetenceBadge } from "@/lib/rentals/competence-status";
import { RentalPaymentBadge, RentalStatusBadge } from "./RentalStatusBadge";

export function RentalCard({
  contract,
  onClick,
  badges,
  badgesLoading = false,
  badgesError = false,
  showCommission = false,
}: {
  contract: RentalContractFull;
  onClick: () => void;
  badges?: CompetenceBadge[];
  badgesLoading?: boolean;
  badgesError?: boolean;
  showCommission?: boolean;
}) {
  const { property, brand } = contract;
  const title = property.apelido || property.logradouro || "Contrato de aluguel";
  const end = new Date(contract.dataFim);
  const days = Math.ceil((end.getTime() - Date.now()) / 86400000);
  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-base font-semibold leading-tight">{title}</h3>
          <p className="mt-1 flex items-start gap-1 text-xs text-muted-foreground">
            <MapPin aria-hidden className="size-3.5 shrink-0" />
            {[property.bairro, property.cidade].filter(Boolean).join(" · ") || property.logradouro}
          </p>
        </div>
        <span
          className={
            (brand === "morar" ? "bg-orange-100 text-orange-900" : "bg-primary/10 text-primary") +
            " rounded-full px-2 py-1 text-xs font-semibold"
          }
        >
          {brand === "morar" ? "Morar" : brand === "cordial" ? "Cordial" : "Cordial e Morar"}
        </span>
      </div>
      <div className="space-y-1 text-xs text-muted-foreground">
        <p className="flex items-center gap-1.5">
          <UserRound aria-hidden className="size-3.5" />
          {contract.tenant.nome}
          {contract.tenants && contract.tenants.length > 1 && " +" + (contract.tenants.length - 1)}
        </p>
        <p className="flex flex-wrap items-center gap-1.5">
          <CalendarClock aria-hidden className="size-3.5" />
          {formatRentalDate(contract.dataInicio)} a {formatRentalDate(contract.dataFim)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-border py-2 text-xs">
        <span className="inline-flex items-center gap-1">
          <FileText aria-hidden className="size-3.5 text-primary" />
          Contrato <RentalStatusBadge status={contract.status} />
        </span>
        <span className="inline-flex items-center gap-1">
          <Wallet aria-hidden className="size-3.5 text-primary" />
          Pagamento <RentalPaymentBadge status={contract.paymentStatus} />
        </span>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-1 text-xs">
        <strong className="text-base text-primary">
          {brl(contract.valorMensal)} <span className="text-xs font-medium">/ mês</span>
        </strong>
        {contract.proximoVencimento && (
          <span>Próx. vencimento {formatRentalDate(contract.proximoVencimento)}</span>
        )}
        {showCommission && !!contract.comissaoMensal && (
          <span>Comissão {brl(contract.comissaoMensal)}</span>
        )}
        {contract.status === "ativo" && days > 0 && days <= 30 && (
          <span className="text-amber-800">
            Contrato vence em {days} {days === 1 ? "dia" : "dias"}
          </span>
        )}
      </div>
      {badgesLoading || badgesError || badges?.length ? (
        <div className="space-y-1.5 text-xs">
          <p className="flex items-center gap-1.5 font-semibold">
            <Receipt aria-hidden className="size-3.5 text-primary" />
            Emissões da competência
          </p>
          {badgesError ? (
            <p>Situação indisponível</p>
          ) : badgesLoading ? (
            <p>Consultando…</p>
          ) : (
            <ul className="flex flex-wrap gap-1">
              {badges?.map((b) => (
                <li
                  key={b.kind}
                  className={
                    (b.state === "pendente"
                      ? "bg-amber-50 text-amber-900"
                      : b.state === "pago" || b.state === "emitido"
                        ? "bg-emerald-50 text-emerald-900"
                        : "bg-muted text-foreground") + " rounded-md px-2 py-1"
                  }
                >
                  {b.label}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      <button
        type="button"
        aria-label={"Abrir aluguel · " + title}
        onClick={onClick}
        className="mt-auto flex min-h-11 w-full items-center justify-between rounded-lg bg-primary/5 px-3 text-sm font-semibold text-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary"
      >
        Abrir aluguel
        <ChevronRight aria-hidden className="size-4" />
      </button>
    </article>
  );
}
