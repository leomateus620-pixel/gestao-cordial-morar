import { useId, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, Download, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  downloadRentalReceiptOriginal,
  getRentalReceiptTenantView,
} from "@/lib/rentals/emissions.functions";
import { RECEIPT_COMPANIES } from "@/lib/rentals/receipt-model";
import { buildTenantReceiptPdf } from "@/lib/rentals/receipt-pdf";
import { receiptDownloadFileName, type ReceiptDownloadKind } from "@/lib/rentals/receipt-download";
import { TENANT_RECEIPT_UNAVAILABLE } from "@/lib/rentals/receipt-registration";

export type ReceiptDownloadRecord = {
  id: string;
  contract_id: string;
  competencia: string;
  created_at: string;
  tenantDownloadAvailable: boolean;
  internalDownloadAvailable: boolean;
};

export function ReceiptDownloadMenu({ receipt }: { receipt: ReceiptDownloadRecord }) {
  const getTenant = useServerFn(getRentalReceiptTenantView);
  const getOriginal = useServerFn(downloadRentalReceiptOriginal);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const unavailableMessage = useId();
  const issuedAt = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(receipt.created_at));
  const [year, month] = receipt.competencia.split("-");

  async function download(kind: ReceiptDownloadKind) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const data = {
        emissionId: receipt.id,
        contractId: receipt.contract_id,
        competencia: receipt.competencia,
      };
      let file: Blob;
      if (kind === "locatario") {
        const model = await getTenant({ data });
        const logo = await fetch(RECEIPT_COMPANIES[model.brand].logo);
        if (!logo.ok) throw new Error("Não foi possível carregar a marca do recibo.");
        const pdf = await buildTenantReceiptPdf(model, new Uint8Array(await logo.arrayBuffer()));
        file = new Blob([new Uint8Array(pdf)], { type: "application/pdf" });
      } else {
        const response = await getOriginal({ data });
        if (!response.ok) throw new Error("Não foi possível baixar o PDF original.");
        file = await response.blob();
      }
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = receiptDownloadFileName(receipt.competencia, kind);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível baixar o recibo.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 min-w-0 rounded-lg border border-border px-3 py-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs">
        <span className="font-semibold text-foreground">
          Recibo emitido · {month}/{year}
        </span>
        <span className="text-muted-foreground">{issuedAt}</span>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            aria-busy={busy}
            className="mt-2 min-h-11 w-full justify-start px-2.5"
          >
            {busy ? <Loader2 className="animate-spin" /> : <Download />}
            {busy ? "Preparando PDF…" : "Baixar recibo"}
            <ChevronDown className="ml-auto" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          collisionPadding={10}
          className="w-[min(20rem,calc(100vw-20px))] space-y-1 p-1.5"
        >
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            Recibo de {month}/{year}
          </DropdownMenuLabel>
          <DropdownMenuItem
            disabled={busy || !receipt.tenantDownloadAvailable}
            onSelect={() => void download("locatario")}
            className="min-h-12 cursor-pointer rounded-md bg-primary/10 font-semibold text-primary focus:bg-primary/20 focus:text-primary"
          >
            <Download />
            Baixar só a via do locatário
          </DropdownMenuItem>
          {!receipt.tenantDownloadAvailable && (
            <p id={unavailableMessage} className="px-2 py-1 text-xs text-muted-foreground">
              {TENANT_RECEIPT_UNAVAILABLE}
            </p>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={busy || !receipt.internalDownloadAvailable}
            aria-describedby={receipt.tenantDownloadAvailable ? undefined : unavailableMessage}
            onSelect={() => void download("interno")}
            className="min-h-12 cursor-pointer rounded-md"
          >
            <FileText />
            <span className="min-w-0 flex-1">Baixar as três vias</span>
            <span className="shrink-0 rounded-full bg-muted px-2 py-1 text-xs font-semibold text-muted-foreground">
              Uso interno
            </span>
          </DropdownMenuItem>
          {!receipt.internalDownloadAvailable && (
            <p className="px-2 py-1 text-xs text-muted-foreground">
              PDF original indisponível no armazenamento privado.
            </p>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
