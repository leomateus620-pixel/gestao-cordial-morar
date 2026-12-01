import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getRentalContractDeletionImpact } from "@/lib/rentals/rentals.functions";
import { friendlyActionError, needsReinforcedConfirmation } from "@/lib/rentals/contract-deletion";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function DeleteRentalDialog({
  contractId,
  address,
  open,
  onOpenChange,
  onConfirm,
}: {
  contractId: string;
  address: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (options: { confirmSignedInspection: boolean }) => Promise<void>;
}) {
  const loadImpact = useServerFn(getRentalContractDeletionImpact);
  const impact = useQuery({
    queryKey: ["rentals", "deletion-impact", contractId],
    queryFn: () => loadImpact({ data: { id: contractId } }),
    enabled: open,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const data = impact.data;
  const reasons = data?.reasons ?? [];
  const reinforced = data ? needsReinforcedConfirmation(data) : false;
  const canDelete =
    !!data && reasons.length === 0 && (!reinforced || typed.trim().toUpperCase() === "EXCLUIR");

  async function confirm() {
    setBusy(true);
    try {
      await onConfirm({ confirmSignedInspection: reinforced });
      setTyped("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        if (!next) setTyped("");
        onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir esta pasta de aluguel?</AlertDialogTitle>
          <AlertDialogDescription>{address}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-3 text-sm" aria-live="polite">
          {impact.isLoading && (
            <p className="text-muted-foreground">Conferindo o que está na pasta…</p>
          )}
          {impact.isError && (
            <p role="alert" className="text-destructive">
              {friendlyActionError(
                impact.error,
                "Não foi possível conferir esta pasta agora. Tente novamente.",
              )}
            </p>
          )}
          {data && reasons.length > 0 && (
            <div
              role="alert"
              className="space-y-1 rounded-lg bg-destructive/8 p-3 text-destructive"
            >
              <p className="font-semibold">Esta pasta não pode ser excluída:</p>
              <ul className="list-disc pl-5">
                {reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
          )}
          {data && reasons.length === 0 && (
            <>
              <p>Também serão removidos:</p>
              <ul className="list-disc pl-5 text-muted-foreground">
                <li>{plural(data.documents, "documento anexado", "documentos anexados")}</li>
                <li>
                  {plural(data.openInspections + data.signedInspections, "vistoria", "vistorias")}
                </li>
                <li>{plural(data.emissions, "recibo emitido", "recibos emitidos")}</li>
                <li>Imóvel e locatário que não tenham outro aluguel</li>
              </ul>
              <p className="font-medium">Esta ação não pode ser desfeita.</p>
              {reinforced && (
                <label className="block space-y-1.5 rounded-lg bg-amber-500/10 p-3">
                  <span className="block font-semibold text-amber-900">
                    Há{" "}
                    {plural(data.signedInspections, "vistoria concluída", "vistorias concluídas")}{" "}
                    com termo registrado. Digite EXCLUIR para confirmar.
                  </span>
                  <Input
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    aria-label="Digite EXCLUIR para confirmar"
                    autoComplete="off"
                  />
                </label>
              )}
            </>
          )}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={!canDelete || busy}
            onClick={() => void confirm().catch(() => undefined)}
          >
            {busy ? "Excluindo…" : "Excluir pasta"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
