import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, ExternalLink, FileCheck2, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useSession } from "@/lib/auth-mock";
import { listDrafts, listPending } from "@/lib/vistoria/local-store";
import { signInspectionDocument } from "@/lib/vistoria/vistoria.functions";
import type { ContractEntryInspectionState } from "@/lib/rentals/entry-inspection.server";
import type { RentalInspectionKind } from "@/lib/rentals/entry-inspection";
import { listRentalContractDocuments } from "@/lib/rentals/rentals.functions";
import {
  confirmRentalExternalInspection,
  previewRentalInspectionAttachment,
} from "@/lib/rentals/external-inspection.functions";
import {
  EXTERNAL_INSPECTION_MAX_BYTES,
  type ExternalInspectionDocument,
} from "@/lib/rentals/external-inspection";

export function ExternalInspectionTerm({ term }: { term: ExternalInspectionDocument }) {
  const sign = useServerFn(signInspectionDocument);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function open(download: boolean) {
    const tab = download ? null : window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    setLoading(true);
    setError("");
    try {
      const { url } = await sign({
        data: { inspectionId: term.inspectionId, version: term.version, download },
      });
      if (tab) tab.location.replace(url);
      else if (download) {
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) throw new Error("PDF indisponível.");
        const objectUrl = URL.createObjectURL(await response.blob());
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = term.fileName;
        link.click();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
      } else window.location.assign(url);
    } catch {
      tab?.close();
      setError("Não foi possível acessar o PDF. Atualize a tela e tente novamente.");
    } finally {
      setLoading(false);
    }
  }
  const registered = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(term.registeredAt));
  return (
    <div className="w-full min-w-0 space-y-3 rounded-xl border bg-background/70 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <FileCheck2 className="size-4 text-primary" />
        <strong className="text-sm">Termo anexado</strong>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs">Origem externa</span>
      </div>
      <div className="space-y-1 text-xs text-muted-foreground">
        <p className="break-all font-medium text-foreground">{term.fileName}</p>
        <p>
          Versão {term.version} · Conferido no sistema em {registered}
        </p>
        {term.inspectedOn && (
          <p>Data da vistoria no documento · {term.inspectedOn.split("-").reverse().join("/")}</p>
        )}
        <p>Assinaturas devem ser verificadas no PDF original.</p>
        <p>Para corrigir o vínculo, procure a administração.</p>
      </div>
      {term.available ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={loading}
            onClick={() => void open(false)}
          >
            <ExternalLink /> Ver PDF
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            disabled={loading}
            onClick={() => void open(true)}
          >
            <Download /> Baixar
          </Button>
        </div>
      ) : (
        <p role="alert" className="text-sm text-destructive">
          PDF indisponível. Solicite à administração a verificação do arquivo original.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function RentalExternalInspectionDialog({
  state,
  kind,
  rentalLabel,
  onClose,
  onRegistered,
}: {
  state: ContractEntryInspectionState;
  kind: RentalInspectionKind;
  rentalLabel?: string;
  onClose: () => void;
  onRegistered: () => Promise<void>;
}) {
  const session = useSession();
  const list = useServerFn(listRentalContractDocuments);
  const previewAttachment = useServerFn(previewRentalInspectionAttachment);
  const confirm = useServerFn(confirmRentalExternalInspection);
  const files = useQuery({
    queryKey: ["rentals", "documents", state.contractId, false],
    queryFn: () => list({ data: { contractId: state.contractId } }),
  });
  const attachments = (files.data ?? []).filter(
    (d) =>
      d.category === "termo_vistoria" &&
      d.filePath &&
      (d.sizeBytes ?? 0) <= EXTERNAL_INSPECTION_MAX_BYTES &&
      (d.mimeType === "application/pdf" || /\.pdf$/i.test(d.fileName)),
  );
  const target = kind === "entrada" ? state.entryImport : state.exitImport;
  const label = kind === "entrada" ? "Vistoria de entrada" : "Vistoria de saída";
  const [file, setFile] = useState<File | null>(null);
  const [sourceId, setSourceId] = useState("");
  const [inspectedOn, setInspectedOn] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [localPreview, setLocalPreview] = useState("");
  useEffect(() => {
    if (!file) {
      setLocalPreview("");
      return;
    }
    const url = URL.createObjectURL(new Blob([file], { type: "application/pdf" }));
    setLocalPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const remote = useQuery({
    queryKey: ["rental-external-preview", state.contractId, sourceId],
    queryFn: () => previewAttachment({ data: { contractId: state.contractId, sourceId } }),
    enabled: !!sourceId,
    gcTime: 0,
    staleTime: 0,
  });
  const pdf = sourceId ? remote.data : localPreview;
  const fileName = file?.name ?? attachments.find((d) => d.id === sourceId)?.fileName;
  async function submit() {
    if (request.current || !accepted || (!file && !sourceId) || !state.contractRevision) return;
    request.current = true;
    setBusy(true);
    setProblem("");
    try {
      if (target && session?.id) {
        const [drafts, media] = await Promise.all([
          listDrafts(session.id, target.id),
          listPending(session.id, target.id),
        ]);
        if (drafts.length || media.length)
          throw new Error(
            "Há dados ou evidências salvos neste aparelho. Continue a vistoria e sincronize antes de vincular o PDF.",
          );
      }
      const form = new FormData();
      form.set(
        "confirmation",
        JSON.stringify({
          contractId: state.contractId,
          kind,
          contractRevision: state.contractRevision,
          inspectionId: target?.id ?? null,
          revision: target?.revision ?? null,
          inspectedOn: inspectedOn || null,
          sourceId: sourceId || undefined,
        }),
      );
      if (file) form.set("file", file);
      await confirm({ data: form });
      await onRegistered();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Não foi possível registrar o termo.");
    } finally {
      request.current = false;
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !request.current) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Anexar termo existente</DialogTitle>
          <DialogDescription>Confira o original antes de registrar o vínculo.</DialogDescription>
        </DialogHeader>
        <form
          className="min-w-0 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <dl className="grid gap-2 rounded-xl border bg-muted/25 p-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Locação</dt>
              <dd className="break-words font-semibold">{rentalLabel || state.rentalLabel}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Tipo de vistoria</dt>
              <dd className="font-semibold">{label}</dd>
            </div>
          </dl>
          {target && (
            <p className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm">
              O PDF será vinculado à vistoria atual. Os dados e as evidências já salvos ficam
              disponíveis para consulta.
            </p>
          )}
          <fieldset disabled={busy} className="min-w-0 space-y-3">
            <label className="block space-y-1 text-sm font-medium">
              <span>Selecionar PDF</span>
              <Input
                ref={fileInput}
                type="file"
                accept="application/pdf,.pdf"
                className="file:mr-2"
                onChange={(event) => {
                  const chosen = event.target.files?.[0] ?? null;
                  setAccepted(false);
                  setSourceId("");
                  const tooLarge =
                    chosen && (!chosen.size || chosen.size > EXTERNAL_INSPECTION_MAX_BYTES);
                  setFile(tooLarge ? null : chosen);
                  setProblem(tooLarge ? "Selecione um PDF de até 5 MB." : "");
                  if (tooLarge) event.target.value = "";
                }}
              />
            </label>
            {attachments.length > 0 && (
              <label className="block space-y-1 text-sm font-medium">
                <span>Ou usar um PDF de Anexos</span>
                <select
                  className="block min-h-11 w-full rounded-md border bg-background px-2"
                  value={sourceId}
                  onChange={(event) => {
                    setSourceId(event.target.value);
                    setFile(null);
                    setAccepted(false);
                    setProblem("");
                    if (fileInput.current) fileInput.current.value = "";
                  }}
                >
                  <option value="">Selecione um termo externo</option>
                  {attachments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fileName}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="block space-y-1 text-sm font-medium">
              <span>Data da vistoria no documento (opcional)</span>
              <Input
                className="w-full sm:w-auto"
                type="date"
                value={inspectedOn}
                onChange={(e) => setInspectedOn(e.target.value)}
              />
            </label>
            {fileName && (
              <div className="min-w-0 rounded-xl border p-2.5">
                <p className="mb-2 flex items-start gap-2 text-sm font-medium">
                  <FileText className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span className="break-all">{fileName}</span>
                </p>
                {pdf && (
                  <>
                    <iframe
                      title="Prévia do PDF selecionado"
                      src={pdf + "#toolbar=0&navpanes=0&view=FitH"}
                      className="h-48 w-full rounded-lg border sm:h-64"
                    />
                    <a
                      className="inline-flex min-h-11 items-center text-sm text-primary underline"
                      href={pdf}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Abrir PDF em outra aba
                    </a>
                  </>
                )}
                {sourceId && remote.isError && (
                  <p role="alert" className="text-sm text-destructive">
                    Não foi possível abrir a prévia deste anexo.
                  </p>
                )}
              </div>
            )}
            <label className="flex min-h-11 items-start gap-2 text-sm">
              <input
                className="mt-1 size-4"
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
              />
              <span>
                Conferi que o PDF corresponde a esta locação e ao tipo de vistoria selecionado.
              </span>
            </label>
          </fieldset>
          {problem && (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={busy || !accepted || !pdf}>
              {busy
                ? "Registrando…"
                : target
                  ? "Confirmar e usar PDF existente"
                  : "Confirmar e anexar"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
