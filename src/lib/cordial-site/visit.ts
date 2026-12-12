import type { SiteBrand } from "./brand";
import type { PublicProperty, SiteLead } from "./contract";
import { getSiteBrand } from "./brand";
import { propertySlug } from "./property-slug";

/** Only use the listing verified by the target channel. Keep the existing
 * interest queue and include the preference in the message visible to triage. */
export function visitForQueue(
  lead: SiteLead,
  listing: PublicProperty | undefined,
  brand: SiteBrand,
): SiteLead | null {
  if (
    !lead.visit ||
    lead.kind !== "interesse" ||
    !listing ||
    listing.id !== lead.propertyId ||
    lead.reference !== listing.reference ||
    lead.operation !== listing.operation
  )
    return null;
  const { day, shift } = lead.visit;
  const message = [
    `Pedido de visita · ${getSiteBrand(brand).shortName} · Ref. ${listing.reference} · ${listing.operation}`,
    day && `Dia de preferência: ${day}`,
    shift && `Turno de preferência: ${shift}`,
    "Horário a combinar.",
    lead.message,
  ]
    .filter(Boolean)
    .join("\n");
  return {
    ...lead,
    entryPath: "/imovel/" + propertySlug(listing),
    operation: listing.operation,
    reference: listing.reference,
    message,
  };
}
