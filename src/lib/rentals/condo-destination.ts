export const CONDOMINIO_DESTINOS = ["repassar", "reter_boleto"] as const;
export type CondominioDestino = (typeof CONDOMINIO_DESTINOS)[number];

export function allocateCondominio(centavos: number, destino?: CondominioDestino) {
  const retido = destino === "reter_boleto" ? centavos : 0;
  return { cobrado: centavos, repassado: centavos - retido, retido };
}
