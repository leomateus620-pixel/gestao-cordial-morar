import { z } from "zod";
import type { AttendancePropertyChoice } from "@/types/atendimento";
import type { AttendanceProperty, AttendancePropertyLink } from "./property-options.functions";

export const ATTENDANCE_PROPERTY_LIMIT = 5;
export const ATTENDANCE_PROPERTY_PAGE_SIZE = 24;
const historicalLimit = ATTENDANCE_PROPERTY_LIMIT + 1;

const choice = z.union([
  z.strictObject({ linkId: z.uuid() }),
  z.strictObject({ propertyId: z.uuid() }),
]);
export const linkedPropertyOrderSchema = z.array(choice).max(historicalLimit);
export const linkedPropertyChangesSchema = z.object({
  secondaryOnly: z.boolean().optional(),
  expected: z.array(z.uuid()).max(historicalLimit),
  order: linkedPropertyOrderSchema,
  version: z.iso.datetime({ offset: true }).nullable(),
});

export type PropertySelection =
  | { linkId: string; property: AttendanceProperty | null }
  | { linkId: null; property: AttendanceProperty };

export function propertyChoices(items: PropertySelection[]): AttendancePropertyChoice[] {
  return items.map((item) =>
    item.linkId !== null ? { linkId: item.linkId } : { propertyId: item.property.id },
  );
}

export function selectedPropertyKey(item: PropertySelection) {
  return item.linkId !== null ? item.linkId : item.property.id;
}

export function asPropertySelection(links: AttendancePropertyLink[]): PropertySelection[] {
  return links.map(({ linkId, property }) => ({ linkId, property }));
}
