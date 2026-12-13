import { googleDraftProblems, type GoogleStoredDraft } from "@/lib/ads/google-drafts.model";
import { DraftButton } from "./StudioPreview";
import { googleSteps, useGoogleDrafts } from "./useGoogleDrafts";

export function GoogleDraftShelf({
  agency,
  accountId,
  onOpen,
}: {
  agency: "morar" | "cordial" | "todas";
  accountId?: string;
  onOpen: (draft: GoogleStoredDraft, trigger: HTMLElement) => void;
}) {
  const { drafts, scope } = useGoogleDrafts(agency, accountId);
  if (!scope) return null;
  if (drafts.isError)
    return (
      <button type="button" className="result-link" onClick={() => void drafts.refetch()}>
        Tentar carregar rascunhos do Google novamente
      </button>
    );
  const pending = drafts.data?.filter((d) => d.command?.state !== "linked");
  if (!pending?.length) return null;
  return (
    <section className="studio-drafts">
      <h2>Continuar edição no Google</h2>
      <ul>
        {pending.map((d) => (
          <li key={d.id}>
            <DraftButton
              name={d.payload.name}
              agency={d.imobiliaria === "morar" ? "Morar" : "Cordial"}
              date={d.updated_at}
              status={d.command ? "Conferir envio" : "Rascunho"}
              step={
                !d.command
                  ? googleSteps[googleDraftProblems(d.payload)[0]?.step ?? 4].label
                  : undefined
              }
              onOpen={(el) => onOpen(d, el)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
