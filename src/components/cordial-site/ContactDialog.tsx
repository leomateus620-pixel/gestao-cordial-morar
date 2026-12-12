import * as Dialog from "@radix-ui/react-dialog";
import { useId, type RefObject } from "react";
import { X } from "lucide-react";
import { getSiteBrand, type SiteBrand } from "@/lib/cordial-site/brand";
import { ContactFields, type ContactListing } from "./ContactForm";

const visitNote = "Indique sua preferência. O horário será combinado pela equipe.";

// Render the same fields in the initial document. A native modal supplies focus
// trapping and Escape while the shared validation and receipt code is in flight.
export function InitialVisit({ brand, property }: { brand: SiteBrand; property: ContactListing }) {
  const config = getSiteBrand(brand);
  const id = useId();
  return (
    <dialog
      data-initial-visit=""
      aria-labelledby={id + "-title"}
      aria-describedby={id + "-note"}
      className={config.themeClass + " cs-drawer cs-contact-drawer"}
    >
      <h2 id={id + "-title"}>Solicitar visita</h2>
      <p id={id + "-note"}>
        {config.shortName} · Ref. {property.reference} ·{" "}
        {property.operation === "aluguel" ? "Aluguel" : "Venda"}
        <br />
        {visitNote}
      </p>
      <button
        type="button"
        className="cs-icon-button cs-dialog-close"
        aria-label="Fechar formulário"
      >
        <X />
      </button>
      <div
        data-contact-root="visita"
        data-contact-id={id}
        data-privacy-ready="true"
        style={{ display: "contents" }}
      >
        <ContactFields
          id={id}
          kind="interesse"
          brand={brand}
          enabled
          property={property}
          visit
          earlyVisit
        />
      </div>
    </dialog>
  );
}

export function ContactDialog({
  brand,
  property: p,
  purpose,
  onClose,
  returnFocus,
}: {
  brand: SiteBrand;
  property: ContactListing;
  purpose: "visit" | "message" | null;
  onClose: () => void;
  returnFocus: RefObject<HTMLElement | null>;
}) {
  const config = getSiteBrand(brand);
  const rent = p.operation === "aluguel";
  const id = useId();
  return (
    <Dialog.Root
      open={!!purpose}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className={`${config.themeClass} cs-dialog-overlay`} />
        <Dialog.Content
          className={`${config.themeClass} cs-drawer cs-contact-drawer`}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocus.current?.focus();
          }}
        >
          <Dialog.Title>
            {purpose === "visit" ? "Solicitar visita" : "Enviar mensagem"}
          </Dialog.Title>
          <Dialog.Description>
            {config.shortName} · Ref. {p.reference} · {rent ? "Aluguel" : "Venda"}
            <br />
            {purpose === "visit" ? visitNote : "A equipe vai entrar em contato contigo."}
          </Dialog.Description>
          <Dialog.Close className="cs-icon-button cs-dialog-close" aria-label="Fechar formulário">
            <X />
          </Dialog.Close>
          <ContactFields
            id={id}
            kind="interesse"
            brand={brand}
            enabled
            property={p}
            visit={purpose === "visit"}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
