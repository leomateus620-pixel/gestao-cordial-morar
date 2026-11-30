import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-mock";
import { inspectionKey } from "@/lib/vistoria/use-inspection";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ClipboardCheck, FileCheck2, Paperclip, ShieldCheck } from "lucide-react";
import { startRentalInspection } from "@/lib/vistoria/vistoria.functions";
import { Button } from "@/components/ui/button";
import { getContractEntryInspectionState } from "@/lib/rentals/rentals.functions";
import {
  entryInspectionAction,
  exitInspectionAction,
  type RentalInspectionKind,
} from "@/lib/rentals/entry-inspection";
import { ExternalInspectionTerm, RentalExternalInspectionDialog } from "./RentalExternalInspection";
import { STATUS_LABEL, type InspectionStatus } from "@/lib/vistoria/model";

/**
 * Termo de vistoria de entrada ou de saída de um aluguel. Regras puras em
 * entry-inspection.ts: entrada exige contrato salvo e conferido; saída exige a
 * entrada concluída com o termo registrado. Uma vistoria por tipo e contrato.
 */
export function RentalEntryInspection({
  contractId,
  sectionId,
  kind = "entrada",
  returnToForm = false,
  preventStart = false,
  rentalLabel,
}: {
  contractId: string | null;
  returnToForm?: boolean;
  preventStart?: boolean;
  rentalLabel?: string;
  sectionId: string;
  kind?: RentalInspectionKind;
}) {
  const stateFn = useServerFn(getContractEntryInspectionState);
  const navigate = useNavigate();
  const start = useServerFn(startRentalInspection);
  const cache = useQueryClient();
  const session = useSession();
  const inFlight = useRef(false);
  const attachmentButton = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAttachment, setShowAttachment] = useState(false);
  const [suggestRooms, setSuggestRooms] = useState(true);
  const query = useQuery({
    queryKey: ["rental-entry-inspection", contractId],
    queryFn: () => stateFn({ data: { contractId: contractId! } }),
    enabled: !!contractId,
    staleTime: 0,
  });
  const state = query.data;
  const isExit = kind === "saida";
  const word = isExit ? "saída" : "entrada";

  const action =
    !state || !contractId
      ? null
      : isExit
        ? exitInspectionAction({
            contractId,
            entry: {
              id: state.existingInspectionId,
              status: state.existingInspectionStatus,
              hasDocument: state.entryHasDocument,
            },
            existingExitId: state.exitInspectionId,
          })
        : entryInspectionAction({
            contractId,
            gate: {
              unlocked: state.unlocked,
              reviewedDocumentId: null,
              reviewedAt: state.reviewedAt,
              missing: state.missing,
            },
            existingInspectionId: state.existingInspectionId,
          });

  const status = isExit ? state?.exitInspectionStatus : state?.existingInspectionStatus;
  const hasDoc = isExit ? state?.exitHasDocument : state?.entryHasDocument;
  const external = isExit ? state?.exitExternalTerm : state?.entryExternalTerm;
  const target = isExit ? state?.exitImport : state?.entryImport;
  const attachmentBlocked = !contractId
    ? "No Checklist do contrato, use Confirmar e salvar contrato. Depois volte a Vistorias."
    : preventStart
      ? "Use Salvar alterações e depois confira a revisão atual no Checklist do contrato."
      : !state?.unlocked
        ? "No Checklist do contrato, use Marcar como conferido no documento da revisão atual."
        : isExit && !state.exitUnlocked
          ? "Conclua ou confira o termo de entrada para liberar a saída."
          : target?.finalized
            ? "Já existe um termo registrado. Consulte a versão ativa e procure a administração para corrigir o vínculo."
            : null;
  const statusLabel =
    status && Object.prototype.hasOwnProperty.call(STATUS_LABEL, status)
      ? STATUS_LABEL[status as InspectionStatus]
      : null;
  const openLabel =
    status === "concluida" && hasDoc
      ? "Ver termo"
      : status === "em_revisao"
        ? `Revisar vistoria de ${word}`
        : `Continuar vistoria de ${word}`;

  return (
    <section
      ref={card}
      tabIndex={-1}
      id={sectionId}
      data-rental-section={`vistoria-${kind}`}
      className="scroll-mt-16 rounded-[1.35rem] border border-foreground/[0.07] bg-card/60 p-4 shadow-sm sm:p-5"
      aria-labelledby={`${sectionId}-title`}
    >
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/10">
          {isExit ? <FileCheck2 className="size-4.5" /> : <ClipboardCheck className="size-4.5" />}
        </span>
        <div className="min-w-0">
          <h3
            id={`${sectionId}-title`}
            className="text-[15px] font-extrabold leading-5 text-foreground"
          >
            Vistoria de {word}
          </h3>
        </div>
      </div>

      {!contractId ? (
        <p className="text-sm text-muted-foreground">
          {attachmentBlocked}
          {isExit && " Depois, conclua ou confira o termo de entrada."}
        </p>
      ) : query.isLoading ? (
        <div
          className="h-14 animate-pulse rounded-2xl bg-foreground/[0.05] motion-reduce:animate-none"
          aria-label={`Carregando vistoria de ${word}`}
        />
      ) : query.isError || !state ? (
        <p className="rounded-2xl border border-dashed border-foreground/12 px-3.5 py-3 text-xs font-medium text-foreground/55">
          Não foi possível ler a situação da vistoria de {word}. Recarregue a tela.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {external && <ExternalInspectionTerm term={external} />}
          {external && target?.fieldRecord && (
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              onClick={() =>
                void navigate({
                  to: "/vistorias/$vistoriaId",
                  params: { vistoriaId: external.inspectionId },
                  search: { formulario: returnToForm ? true : undefined },
                })
              }
            >
              Ver registros da vistoria
            </Button>
          )}
          {action?.kind === "open" && !external && (
            <>
              <button
                type="button"
                onClick={() =>
                  navigate({
                    to: "/vistorias/$vistoriaId",
                    params: { vistoriaId: action.inspectionId },
                    search: {
                      formulario: returnToForm ? true : undefined,
                      revisao: status === "em_revisao" ? true : undefined,
                    },
                  })
                }
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-3.5 text-xs font-bold text-primary-foreground hover:opacity-90"
              >
                <ClipboardCheck className="size-4" />
                {openLabel}
              </button>
              {statusLabel && (
                <span className="inline-flex min-h-8 items-center rounded-full bg-primary/10 px-3 text-[11px] font-bold text-primary">
                  {statusLabel}
                </span>
              )}
            </>
          )}
          {action?.kind === "start" && !preventStart && (
            <div className="space-y-2">
              {isExit && state.entryRooms.length > 0 && (
                <label className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={suggestRooms}
                    onChange={(e) => setSuggestRooms(e.target.checked)}
                  />
                  Sugerir cômodos da entrada
                </label>
              )}
              <Button
                type="button"
                className="min-h-11 gap-2"
                disabled={busy}
                onClick={async () => {
                  if (inFlight.current || !contractId) return;
                  inFlight.current = true;
                  setBusy(true);
                  setError(null);
                  try {
                    const inspection = await start({ data: { contractId, kind, suggestRooms } });
                    void cache.invalidateQueries({
                      queryKey: ["rental-entry-inspection", contractId],
                    });
                    await navigate({
                      to: "/vistorias/$vistoriaId",
                      params: { vistoriaId: inspection.id },
                      search: { formulario: returnToForm ? true : undefined },
                    });
                  } catch (cause) {
                    setError(
                      cause instanceof Error ? cause.message : "Não foi possível abrir a vistoria.",
                    );
                  } finally {
                    inFlight.current = false;
                    setBusy(false);
                  }
                }}
              >
                <ClipboardCheck className="size-4" />
                {busy ? "Abrindo…" : `Iniciar vistoria de ${word}`}
              </Button>
              {error && (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
            </div>
          )}
          {preventStart && action?.kind === "start" && (
            <p className="text-sm text-muted-foreground">
              Salve os dados e confira a versão atual para iniciar a vistoria.
            </p>
          )}
          {!external && (
            <Button
              ref={attachmentButton}
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={Boolean(attachmentBlocked) || busy}
              onClick={() => setShowAttachment(true)}
            >
              <Paperclip />{" "}
              {target && !target.finalized ? "Usar PDF existente" : "Anexar termo existente (PDF)"}
            </Button>
          )}
          {!external && attachmentBlocked && (
            <p className="w-full text-xs text-muted-foreground">{attachmentBlocked}</p>
          )}
          {!external && !attachmentBlocked && action?.kind === "blocked" && (
            <p className="flex min-w-0 items-start gap-2 rounded-2xl border border-dashed border-foreground/12 px-3.5 py-3 text-xs font-medium leading-5 text-foreground/55">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" />
              {action.reason}
            </p>
          )}
        </div>
      )}
      {showAttachment && state && (
        <RentalExternalInspectionDialog
          state={state}
          kind={kind}
          rentalLabel={rentalLabel}
          onClose={() => {
            setShowAttachment(false);
            requestAnimationFrame(() => attachmentButton.current?.focus());
          }}
          onRegistered={async () => {
            const fresh = await query.refetch({ throwOnError: true });
            const term = isExit ? fresh.data?.exitExternalTerm : fresh.data?.entryExternalTerm;
            if (!term?.available)
              throw new Error("O termo ainda não pôde ser consultado. Tente novamente.");
            setShowAttachment(false);
            requestAnimationFrame(() => card.current?.focus());
            void cache.invalidateQueries({ queryKey: ["inspections", session?.id] });
            void cache.invalidateQueries({
              queryKey: inspectionKey(term.inspectionId, session?.id),
            });
          }}
        />
      )}
    </section>
  );
}
