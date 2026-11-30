import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Barcode,
  Check,
  Copy,
  FileCheck2,
  FileText,
  Loader2,
  ReceiptText,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import { supabase } from "@/integrations/supabase/client";
import { useRentalNfse } from "@/hooks/useRentalNfse";
import {
  getReceiptCompanyTaxId,
  getRentalEmissionUrl,
  listContractAdjustments,
  listRentalEmissions,
  registerRentalReceipt,
  upsertContractAdjustment,
} from "@/lib/rentals/emissions.functions";
import { buildReceiptModel, type ReceiptInput } from "@/lib/rentals/receipt-model";
import { tenantTotal, tenantTotalSourceFor } from "@/lib/rentals/tenant-total";
import {
  getBoletoPdfUrl,
  listRentalBoletos,
  refreshBoleto,
  retryBoletoPdf,
  type PublicBoleto,
} from "@/lib/boleto/boletos.functions";
import { AmbienteSeal, BoletoConfirmModal, BoletoReconcileModal } from "./BoletoConfirmModal";
import { buildReceiptPdf } from "@/lib/rentals/receipt-pdf";
import { brl, brlCents } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RentalContractFull } from "@/types/rental";
import { ReceiptModal } from "./ReceiptModal";

function FileSlot({
  name,
  date,
  open,
  copy,
}: {
  name?: string | null;
  date?: string;
  open?: () => void;
  copy?: () => Promise<string>;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const formattedDate = date
    ? new Intl.DateTimeFormat("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
        .format(new Date(date))
        .replace(",", "")
    : "";
  if (!name)
    return (
      <div className="mt-4 flex min-h-16 items-center justify-center gap-2 rounded-lg border border-dashed border-border text-xs text-muted-foreground">
        <FileText className="size-4" />
        Nenhum arquivo emitido
      </div>
    );
  return (
    <div className="mt-4 flex min-h-16 min-w-0 items-center gap-2 rounded-lg border border-border px-2">
      <FileText className="size-4 shrink-0 text-muted-foreground" />
      <Button
        variant="link"
        disabled={!open}
        onClick={open}
        className="h-auto min-w-0 flex-1 flex-col items-start gap-1 whitespace-normal px-0 py-2 text-left"
      >
        <span className="line-clamp-2 w-full break-words text-xs">{name}</span>
        <span className="text-[10px] font-normal text-muted-foreground">{formattedDate}</span>
      </Button>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            aria-label={copied ? "Copiado" : `Copiar ${name}`}
            disabled={!copy}
            onClick={async () => {
              try {
                if (!copy) return;
                await navigator.clipboard.writeText(await copy());
                setCopied(true);
                if (timer.current) clearTimeout(timer.current);
                timer.current = setTimeout(() => setCopied(false), 1500);
              } catch {
                toast.error("Não foi possível copiar o link.");
              }
            }}
          >
            {copied ? <Check className="text-emission-nf" /> : <Copy />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{copied ? "Copiado" : "Copiar"}</TooltipContent>
      </Tooltip>
    </div>
  );
}
function EmissionCard({
  title,
  icon: Icon,
  value,
  tone,
  action,
  label,
  disabled,
  busy,
  error,
  emitted,
  test,
  seal,
  disabledReason,
  children,
}: {
  title: string;
  icon: LucideIcon;
  value: number;
  tone: "nf" | "receipt" | "boleto";
  action?: () => void;
  label: string;
  disabled?: boolean;
  busy?: boolean;
  error?: string | null;
  emitted?: boolean;
  test?: boolean;
  seal?: React.ReactNode;
  disabledReason?: string;
  children: React.ReactNode;
}) {
  const tones = {
    nf: "bg-emission-nf text-emission-contrast hover:bg-emission-nf/90",
    receipt: "bg-primary text-primary-foreground hover:bg-primary/90",
    boleto: "bg-emission-boleto text-emission-contrast hover:bg-emission-boleto/90",
  };
  const badges = {
    nf: "bg-emission-nf/10 text-emission-nf",
    receipt: "bg-primary/10 text-primary",
    boleto: "bg-emission-boleto/10 text-emission-boleto",
  };
  return (
    <article className="min-w-0 rounded-2xl bg-emission-surface p-5 ring-1 ring-border">
      <header className="flex items-center gap-3">
        <span
          className={cn(
            "relative grid size-10 shrink-0 place-items-center rounded-full",
            badges[tone],
          )}
        >
          <Icon className="size-5" />
          {emitted && (
            <Check className="absolute -bottom-1 -right-1 size-4 rounded-full bg-emission-surface" />
          )}
        </span>
        <h3 className="text-sm font-semibold">{title}</h3>
        {test && (
          <span className="ml-auto rounded-full bg-emission-nf/10 px-2 py-1 text-[10px] font-semibold text-emission-nf">
            Teste
          </span>
        )}
        {seal && <span className="ml-auto">{seal}</span>}
      </header>
      <p className="my-6 font-mono text-2xl font-semibold tabular-nums">{brlCents(value)}</p>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="block">
            <Button
              disabled={disabled || busy}
              onClick={action}
              className={cn("h-11 w-full rounded-lg text-xs font-semibold", tones[tone])}
            >
              {busy ? <Loader2 className="animate-spin" /> : <Icon />}
              {busy ? "Emitindo…" : label}
            </Button>
          </span>
        </TooltipTrigger>
        {disabled && (
          <TooltipContent>
            {disabledReason ??
              (tone === "boleto"
                ? "Nenhum provedor de boleto configurado."
                : "Emissão indisponível para seu acesso.")}
          </TooltipContent>
        )}
      </Tooltip>
      {error && (
        <div className="mt-2 flex items-center gap-1">
          <p role="alert" title={error} className="truncate text-xs text-destructive">
            {error}
          </p>
          <Button
            variant="link"
            size="sm"
            onClick={action}
            className="shrink-0 px-1 text-xs text-destructive"
          >
            Tentar novamente
          </Button>
        </div>
      )}
      {children}
    </article>
  );
}
export function RentalEmissions({
  contract,
  competencia,
  canEmit,
  onNf,
}: {
  contract: RentalContractFull;
  competencia: string;
  canEmit: boolean;
  onNf: () => void;
}) {
  const list = useServerFn(listRentalEmissions);
  const register = useServerFn(registerRentalReceipt);
  const taxId = useServerFn(getReceiptCompanyTaxId);
  const signedUrl = useServerFn(getRentalEmissionUrl);
  const listAdjustments = useServerFn(listContractAdjustments);
  const saveAdjustment = useServerFn(upsertContractAdjustment);
  const qc = useQueryClient();
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const receiptInFlight = useRef(false);
  const unfinished = useRef<{
    inputKey: string;
    filePath: string;
    fileName: string;
    valores: Record<string, unknown>;
  } | null>(null);
  const recurring = useQuery({
    queryKey: ["rental-contract-adjustments", contract.id],
    queryFn: () => listAdjustments({ data: { contractId: contract.id } }),
    enabled: receiptOpen,
  });
  const real = useRentalNfse(contract.id, canEmit, false);
  const tests = useRentalNfse(contract.id, canEmit, true);
  const docs = useQuery({
    queryKey: ["rental-emissions", contract.id, competencia],
    queryFn: () => list({ data: { contractId: contract.id, competencia } }),
  });
  const receipt = docs.data?.find((row) => row.tipo === "recibo" && row.status === "emitido");
  const listBoletos = useServerFn(listRentalBoletos);
  const refresh = useServerFn(refreshBoleto);
  const retryPdf = useServerFn(retryBoletoPdf);
  const boletoPdfUrl = useServerFn(getBoletoPdfUrl);
  const [boletoModal, setBoletoModal] = useState<"emitir" | "conferir" | null>(null);
  const [boletoBusy, setBoletoBusy] = useState(false);
  const boletos = useQuery({
    queryKey: ["rental-boletos", contract.id, competencia],
    queryFn: () => listBoletos({ data: { contractId: contract.id, competencia } }),
  });
  const boletoAdjustments = useQuery({
    queryKey: ["rental-boleto-adjustments", contract.id],
    queryFn: () => listAdjustments({ data: { contractId: contract.id } }),
  });
  const boletoTotal = tenantTotal(
    tenantTotalSourceFor(contract, competencia, {
      receiptValores: receipt?.valores,
      recurring: boletoAdjustments.data ?? [],
    }),
  ).totalCentavos;
  const boletoList = boletos.data?.boletos ?? [];
  const liveBoleto = boletoList.find((b) => b.estado !== "rejeitado" && b.estado !== "baixado");
  const lastBoleto = boletoList[0];
  const podeEmitirBoleto = Boolean(boletos.data?.podeEmitir);
  async function boletoDone(b: PublicBoleto, mensagem: string) {
    setBoletoModal(null);
    await qc.invalidateQueries({ queryKey: ["rental-boletos", contract.id] });
    await qc.invalidateQueries({ queryKey: ["rental-emissions", contract.id] });
    if (b.estado === "registrado" || b.estado === "liquidado") toast.success(mensagem);
    else toast.error(mensagem);
  }
  async function boletoAction(kind: "refresh" | "pdf") {
    if (!liveBoleto || boletoBusy) return;
    setBoletoBusy(true);
    try {
      if (kind === "refresh") {
        const out = await refresh({ data: { id: liveBoleto.id } });
        toast.success(out.mensagem);
      } else {
        const out = await retryPdf({ data: { id: liveBoleto.id } });
        if (out.boleto.pdfEstado === "pronto") toast.success("PDF do boleto guardado.");
        else toast.error(out.boleto.ultimoErro ?? "O PDF continua pendente.");
      }
      await qc.invalidateQueries({ queryKey: ["rental-boletos", contract.id] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível falar com o Sicredi.");
    } finally {
      setBoletoBusy(false);
    }
  }
  async function openBoletoPdf(id: string) {
    const win = window.open("", "_blank");
    try {
      const url = await boletoPdfUrl({ data: { id } });
      if (win) win.location.href = url;
      else window.location.href = url;
    } catch {
      win?.close();
      toast.error("Não foi possível abrir o PDF do boleto.");
    }
  }
  const notes = [...real.emissions, ...tests.emissions]
    .filter((row) => row.competencia.slice(0, 7) === competencia)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const nf = notes.find((row) => row.status === "emitida" || row.status === "teste_ok");
  const nfBusy = notes.some((row) => row.status === "processando");
  async function saveReceipt(input: ReceiptInput, proofs: Record<string, File> = {}) {
    if (receiptInFlight.current) return;
    receiptInFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const inputKey = JSON.stringify({
        input,
        proofs: Object.entries(proofs).map(([id, f]) => [id, f.name, f.size, f.lastModified]),
      });
      let saved = unfinished.current?.inputKey === inputKey ? unfinished.current : null;
      if (!saved) {
        const ownerAdj = [];
        for (const a of input.ajustesProprietario ?? []) {
          const file = proofs[a.id];
          if (!file) {
            ownerAdj.push({
              id: a.id,
              tipo: a.tipo,
              descricao: a.descricao.trim(),
              valor: a.valor,
            });
            continue;
          }
          const ext = (file.name.split(".").pop() ?? "").toLowerCase();
          if (!["pdf", "jpg", "jpeg", "png"].includes(ext) || file.size > 5 * 1024 * 1024)
            throw new Error("Comprovante deve ser PDF, JPG ou PNG de até 5 MB.");
          const proofPath = `${contract.id}/recibos/comprovantes/${input.competencia}-${Date.now()}-${crypto.randomUUID()}.${ext}`;
          const { error: proofError } = await supabase.storage
            .from("rental-documents")
            .upload(proofPath, file, { contentType: file.type || undefined, upsert: false });
          if (proofError) throw new Error("Não foi possível guardar o comprovante.");
          ownerAdj.push({
            id: a.id,
            tipo: a.tipo,
            descricao: a.descricao.trim(),
            valor: a.valor,
            comprovantePath: proofPath,
          });
        }
        const tenantAdj = (input.ajustesInquilino ?? []).map((a) => ({
          id: a.id,
          tipo: a.tipo,
          descricao: a.descricao.trim(),
          valor: a.valor,
          repassarProprietario: a.repassarProprietario,
          ...(a.recorrenteId ? { recorrenteId: a.recorrenteId } : {}),
        }));
        const clean: ReceiptInput = {
          ...input,
          condominioDestino: input.condominioDestino ?? "repassar",
          ajustesInquilino: tenantAdj,
          ajustesProprietario: ownerAdj,
        };
        const model = buildReceiptModel(contract, clean);
        const cnpj = await taxId({ data: { brand: input.brand } });
        const response = await fetch(model.company.logo);
        if (!response.ok) throw new Error("Não foi possível carregar o logo.");
        const pdf = await buildReceiptPdf(
          model,
          new Uint8Array(await response.arrayBuffer()),
          cnpj,
        );
        const filePath = `${contract.id}/recibos/${input.competencia}-${Date.now()}-${crypto.randomUUID()}.pdf`;
        const { error: uploadError } = await supabase.storage
          .from("rental-documents")
          .upload(filePath, new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), {
            contentType: "application/pdf",
            upsert: false,
          });
        if (uploadError) throw new Error("Não foi possível guardar o PDF.");
        saved = {
          inputKey,
          filePath,
          fileName: model.fileName,
          valores: { ...clean, totalPagar: model.totalPagar, totalReceber: model.totalReceber },
        };
        unfinished.current = saved;
      }
      await register({
        data: {
          contractId: contract.id,
          competencia: input.competencia,
          filePath: saved.filePath,
          fileName: saved.fileName,
          valores: saved.valores,
        },
      });
      unfinished.current = null;
      const toRepeat = (input.ajustesInquilino ?? []).filter((a) => a.repetir && !a.recorrenteId);
      let repeatFailed = false;
      for (const a of toRepeat) {
        try {
          await saveAdjustment({
            data: {
              contractId: contract.id,
              tipo: a.tipo,
              descricao: a.descricao.trim(),
              valor: a.valor,
              repassarProprietario: a.repassarProprietario,
              inicioCompetencia: input.competencia,
              fimCompetencia: a.fimCompetencia ?? null,
            },
          });
        } catch {
          repeatFailed = true;
        }
      }
      if (repeatFailed)
        toast.error("Recibo guardado, mas não foi possível salvar um ajuste recorrente.");
      await qc.invalidateQueries({ queryKey: ["rental-contract-adjustments", contract.id] });
      await qc.invalidateQueries({ queryKey: ["rental-emissions", contract.id] });
      setReceiptOpen(false);
      toast.success("Recibo guardado.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível emitir o recibo.");
    } finally {
      receiptInFlight.current = false;
      setBusy(false);
    }
  }
  async function openFile(id: string) {
    const win = window.open("", "_blank");
    try {
      const url = await signedUrl({ data: { id } });
      if (win) win.location.href = url;
      else window.location.href = url;
    } catch {
      win?.close();
      toast.error("Não foi possível abrir o arquivo.");
    }
  }
  return (
    <TooltipProvider>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <EmissionCard
          title="Emitir NF"
          icon={FileCheck2}
          value={contract.comissaoMensal ?? 0}
          tone="nf"
          label="Emitir NF"
          disabled={!canEmit}
          busy={nfBusy}
          action={onNf}
          emitted={Boolean(nf && !nf.modoTeste)}
          test={nf?.modoTeste ?? true}
        >
          <FileSlot
            name={
              nf
                ? nf.modoTeste
                  ? "Nota de teste — sem valor fiscal"
                  : `NFS-e ${nf.numeroNfse ?? ""}${nf.pdfStatus !== "salvo" ? " · PDF pendente" : ""}`
                : null
            }
            date={nf?.createdAt}
            open={
              nf && !nf.modoTeste
                ? () => {
                    if (nf.pdfStatus === "salvo") void real.openPdf(nf.id);
                    else if (nf.linkPdf) window.open(nf.linkPdf, "_blank", "noopener,noreferrer");
                  }
                : undefined
            }
            copy={nf && !nf.modoTeste ? async () => nf.linkPdf ?? nf.numeroNfse ?? "" : undefined}
          />
        </EmissionCard>
        <EmissionCard
          title="Emitir Recibo"
          icon={ReceiptText}
          value={contract.valorMensal}
          tone="receipt"
          label="Emitir Recibo"
          action={() => setReceiptOpen(true)}
          busy={busy}
          error={error}
          emitted={Boolean(receipt)}
        >
          <FileSlot
            name={receipt?.file_name}
            date={receipt?.created_at}
            open={receipt ? () => void openFile(receipt.id) : undefined}
            copy={receipt ? () => signedUrl({ data: { id: receipt.id } }) : undefined}
          />
        </EmissionCard>
        <EmissionCard
          title="Emitir Boleto"
          icon={Barcode}
          value={boletoTotal / 100}
          tone="boleto"
          label={
            liveBoleto?.estado === "incerto" || liveBoleto?.estado === "enviando"
              ? "Conferir no Sicredi"
              : liveBoleto
                ? "Atualizar situação"
                : "Emitir Boleto"
          }
          disabled={!podeEmitirBoleto || boletos.isLoading}
          disabledReason={
            boletos.isLoading
              ? "Carregando…"
              : "Apenas a administração ou a secretaria emitem boletos."
          }
          busy={boletoBusy}
          action={() => {
            if (liveBoleto?.estado === "incerto" || liveBoleto?.estado === "enviando")
              setBoletoModal("conferir");
            else if (liveBoleto) void boletoAction("refresh");
            else setBoletoModal("emitir");
          }}
          error={!liveBoleto && lastBoleto?.estado === "rejeitado" ? lastBoleto.ultimoErro : null}
          emitted={Boolean(
            liveBoleto && liveBoleto.estado !== "incerto" && liveBoleto.estado !== "enviando",
          )}
          seal={liveBoleto ? <AmbienteSeal ambiente={liveBoleto.ambiente} /> : undefined}
        >
          <FileSlot
            name={
              liveBoleto?.nossoNumero
                ? `Boleto nº ${liveBoleto.nossoNumero}${liveBoleto.pdfEstado !== "pronto" ? " · PDF pendente" : ""}`
                : null
            }
            date={liveBoleto?.createdAt}
            open={
              liveBoleto?.pdfEstado === "pronto"
                ? () => void openBoletoPdf(liveBoleto.id)
                : undefined
            }
            copy={
              liveBoleto?.linhaDigitavel ? async () => liveBoleto.linhaDigitavel ?? "" : undefined
            }
          />
          {liveBoleto && (
            <div className="mt-2 space-y-1 text-[11px] text-muted-foreground">
              <p>
                {liveBoleto.estado === "registrado" &&
                  `Registrado${liveBoleto.pdfEstado !== "pronto" ? " • PDF pendente" : ""} · vence ${liveBoleto.vencimento.split("-").reverse().join("/")}`}
                {liveBoleto.estado === "liquidado" &&
                  "Pago no banco (evidência). A baixa do aluguel continua manual."}
                {(liveBoleto.estado === "incerto" || liveBoleto.estado === "enviando") &&
                  "Resultado incerto: confira antes de qualquer novo envio."}
                {liveBoleto.estado === "baixa_solicitada" && "Baixa solicitada ao banco."}
                {liveBoleto.vencimentoAlterado && " · vencimento alterado"}
                {liveBoleto.ambiente === "sandbox" && " · homologação, sem valor de cobrança"}
              </p>
              {podeEmitirBoleto && liveBoleto.nossoNumero && liveBoleto.pdfEstado !== "pronto" && (
                <Button
                  variant="link"
                  size="sm"
                  className="h-auto px-0 text-[11px]"
                  disabled={boletoBusy}
                  onClick={() => void boletoAction("pdf")}
                >
                  Tentar o PDF de novo
                </Button>
              )}
            </div>
          )}
        </EmissionCard>
      </div>
      {docs.isError && (
        <p role="alert" className="mt-3 text-xs text-destructive">
          Não foi possível carregar os arquivos.
          <Button variant="link" size="sm" onClick={() => void docs.refetch()}>
            Tentar novamente
          </Button>
        </p>
      )}
      {boletos.isError && (
        <p role="alert" className="mt-3 text-xs text-destructive">
          Não foi possível carregar os boletos.
          <Button variant="link" size="sm" onClick={() => void boletos.refetch()}>
            Tentar novamente
          </Button>
        </p>
      )}
      {boletoModal === "emitir" && (
        <BoletoConfirmModal
          contractId={contract.id}
          competencia={competencia}
          onClose={() => setBoletoModal(null)}
          onDone={(b, m) => void boletoDone(b, m)}
        />
      )}
      {boletoModal === "conferir" && liveBoleto && (
        <BoletoReconcileModal
          boleto={liveBoleto}
          onClose={() => setBoletoModal(null)}
          onDone={(b, m) => void boletoDone(b, m)}
        />
      )}
      {receiptOpen && recurring.isError && (
        <p role="alert" className="mt-3 text-xs text-destructive">
          Não foi possível carregar os ajustes recorrentes.
          <Button variant="link" size="sm" onClick={() => void recurring.refetch()}>
            Tentar novamente
          </Button>
        </p>
      )}
      {receiptOpen && recurring.isSuccess && (
        <ReceiptModal
          key={competencia}
          contract={contract}
          competencia={competencia}
          recurring={recurring.data}
          onClose={() => setReceiptOpen(false)}
          onSave={saveReceipt}
          pending={busy}
          error={error}
        />
      )}
    </TooltipProvider>
  );
}
