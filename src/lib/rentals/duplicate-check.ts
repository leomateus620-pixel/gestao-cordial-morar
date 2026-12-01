/** CG-11 — normalization for the "possible duplicate folder" warning. */
export function normalizeRentalText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const STREET_PREFIX = /^(rua|r|avenida|av|travessa|tv|alameda|al|estrada|rodovia|rod|servidao)\s+/;

export function normalizeStreet(value: string | null | undefined) {
  return normalizeRentalText(value).replace(STREET_PREFIX, "");
}

export function normalizeNumber(value: string | null | undefined) {
  return normalizeRentalText(value).replace(/\s+/g, "").replace(/^0+(?=\d)/, "");
}

export type DuplicateProbe = {
  brand: string;
  logradouro: string;
  numero: string | null;
  bairro: string | null;
  tenantNames: string[];
};

export type DuplicateCandidate = {
  id: string;
  brand: string;
  status: string;
  logradouro: string;
  numero: string | null;
  bairro: string | null;
  tenantNames: string[];
};

export function rentalPropertyKey(p: { logradouro: string; numero: string | null; bairro: string | null }) {
  return [normalizeStreet(p.logradouro), normalizeNumber(p.numero), normalizeRentalText(p.bairro)].join("|");
}

/** Same agency, same property (street + number + district) and at least one same tenant name. */
export function findDuplicateRentals(probe: DuplicateProbe, candidates: DuplicateCandidate[]) {
  const key = rentalPropertyKey(probe);
  if (!normalizeStreet(probe.logradouro)) return [];
  const names = new Set(probe.tenantNames.map(normalizeRentalText).filter(Boolean));
  if (!names.size) return [];
  return candidates.filter(
    (c) =>
      c.brand === probe.brand &&
      rentalPropertyKey(c) === key &&
      c.tenantNames.some((n) => names.has(normalizeRentalText(n))),
  );
}
