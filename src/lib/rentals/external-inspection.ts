export const EXTERNAL_INSPECTION_MAX_BYTES = 5 * 1024 * 1024;
export const RENTAL_DOCUMENT_BUCKET = "rental-documents";

export type ExternalInspectionDocument = {
  inspectionId: string;
  version: number;
  fileName: string;
  inspectedOn: string | null;
  registeredAt: string;
  available: boolean;
};
