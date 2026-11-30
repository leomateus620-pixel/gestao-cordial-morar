export type ReceiptDownloadKind = "locatario" | "interno";

export function receiptDownloadFileName(competencia: string, kind: ReceiptDownloadKind) {
  const [year, month] = competencia.split("-");
  const suffix = kind === "locatario" ? "Via do locatário" : "Três vias";
  return `Recibo - ${month}-${year} - ${suffix}.pdf`;
}

export function isPrivateReceiptPath(path: string | null, contractId: string): path is string {
  return Boolean(
    path?.startsWith(`${contractId}/`) &&
    /\.pdf$/i.test(path) &&
    !path.includes("..") &&
    !path.includes("\\"),
  );
}
