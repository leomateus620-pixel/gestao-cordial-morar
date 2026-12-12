import { WhatsAppIcon } from "./SocialIcons";
import { floatWhatsappLink } from "@/lib/cordial-site/whatsapp-float";
import { measureAudienceAction } from "@/lib/site-audience/client";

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
  const open = () => {
    const url = floatWhatsappLink(number, brandName, isProperty ? window.location.href : null);
    measureAudienceAction("morar", { kind: "whatsapp_click", placement: "floating" });
    window.open(url, "_blank", "noopener,noreferrer");
  };
  return (
    <div className="ms-wa-float">
      <button
        type="button"
        className="ms-wa-button"
        aria-label={`Conversar com a ${shortName} no WhatsApp`}
        onClick={open}
      >
        <WhatsAppIcon width={26} height={26} />
        <span className="ms-wa-label">Fale com a {shortName}</span>
      </button>
    </div>
  );
}
