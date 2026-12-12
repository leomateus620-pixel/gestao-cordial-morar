import { createRoot, hydrateRoot } from "react-dom/client";
import { type ContactListing, ContactFields } from "@/components/cordial-site/ContactForm";
import { ContactDialog } from "@/components/cordial-site/ContactDialog";
import type { SiteBrand } from "./brand";

export function connectContact(
  shell: HTMLElement,
  brand: SiteBrand,
  listing: ContactListing | null,
  signal: AbortSignal,
) {
  const form = shell.querySelector<HTMLElement>("[data-contact-root]");
  const placeholder = form?.cloneNode(true);
  const initialVisit = form?.dataset.contactRoot === "visita";
  const root =
    form &&
    hydrateRoot(
      form,
      <ContactFields
        brand={brand}
        enabled={form.dataset.privacyReady === "true"}
        id={form.dataset.contactId!}
        kind={
          initialVisit
            ? "interesse"
            : form.dataset.contactRoot === "captacao"
              ? "captacao"
              : "contato"
        }
        visit={initialVisit}
        earlyVisit={initialVisit}
        property={initialVisit && listing ? listing : undefined}
      />,
    );
  const visits = createRoot(document.createDocumentFragment());
  signal.addEventListener("abort", () => {
    visits.unmount();
    root?.unmount();
    if (form && placeholder) form.replaceWith(placeholder);
  });
  return (element: HTMLElement) => {
    if (!listing || signal.aborted) return;
    visits.render(
      <ContactDialog
        brand={brand}
        property={listing}
        purpose={element.hasAttribute("data-request-visit") ? "visit" : "message"}
        returnFocus={{ current: element }}
        onClose={() => visits.render(null)}
      />,
    );
  };
}
