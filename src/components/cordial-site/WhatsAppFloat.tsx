import { WhatsAppIcon } from "./SocialIcons";
import { floatWhatsappLink } from "@/lib/cordial-site/whatsapp-float";
import { audienceContactLink } from "@/lib/site-audience/client";

export function WhatsAppFloat({
  number,
  brandName,
  shortName,
  isProperty,
}: {
  number: string;
  brandName: string;
  shortName: string;
  isProperty: boolean;
}) {
  return (
    <div className="ms-wa-float">
      <a
        target="_blank"
        rel="noopener noreferrer"
        href={floatWhatsappLink(
          number,
          brandName,
          isProperty && typeof window !== "undefined" ? window.location.href : null,
        )}
        className="ms-wa-button"
        aria-label={`Conversar com a ${shortName} no WhatsApp`}
        {...audienceContactLink("morar", "whatsapp_click", "floating")}
      >
        <WhatsAppIcon width={26} height={26} />
        <span className="ms-wa-label">Fale com a {shortName}</span>
      </a>
    </div>
  );
}
