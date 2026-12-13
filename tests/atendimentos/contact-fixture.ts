import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { setup } from "./catalog-fixture";

export async function schema() {
  const sql = (file: string) => readFile(new URL(file, import.meta.url), "utf8");
  const migration = (name: string) => sql("../../drizzle/migrations/" + name + ".sql");
  const canonical = await migration("0039_meta_ads_leadgen");
  // Replay the repository's notification RPCs, not a direct-table approximation of the bell.
  const notifications = await sql(
    "../../supabase/migrations/20260728034224_9d1c2eb8-19fa-473c-9eda-cdd9707505a7.sql",
  );
  const readers = notifications.slice(
    notifications.indexOf("CREATE OR REPLACE FUNCTION public.list_my_notifications("),
    notifications.indexOf("CREATE OR REPLACE FUNCTION public.get_notification_management_summary("),
  );
  return [
    setup,
    canonical
      .slice(
        canonical.indexOf("CREATE FUNCTION public.meta_phone_identity"),
        canonical.indexOf("GRANT EXECUTE ON FUNCTION public.meta_phone_identity"),
      )
      .split("REVOKE")[0],
    "REVOKE ALL ON FUNCTION public.meta_phone_identity(text) FROM PUBLIC,anon,authenticated;",
    await sql("contact-fixture.sql"),
    readers,
    await migration("0129_attendance_property_alternatives"),
    await migration("0134_attendance_linked_properties"),
    await migration("0156_attendance_recontact"),
    await migration("0157_verify_attendance_recontact"),
  ];
}
export const actor = (i = 1) => "00000000-0000-4000-8000-00000000000" + i;
export const identity = {
  cliente_nome: "Cliente de Teste",
  telefone: "(55) 99901-0203",
  email: "nome@example.invalid",
  corretor_id: actor(2),
  corretor_nome: "texto ignorado",
  imobiliaria: "cordial",
  finalidade: "compra",
  tipo_imovel: "casa",
  prioridade: "media",
  contato_preferencial: "whatsapp",
  origem: "indicacao",
  status: "proposta_enviada",
  pipeline_stage: "proposta",
  historico_inicial: "Entrada original",
  observacoes: "Observação original",
  proximo_retorno: "2027-02-04T13:00:00.000Z",
};
export const request = (token: string, target?: string, extra: Record<string, unknown> = {}) => ({
  requestId: randomUUID(),
  token,
  intent: target ? "register" : "create",
  attendanceId: target,
  contactedAt: new Date().toISOString(),
  channel: "ligacao",
  summary: "Solicitou novas opções",
  requests: "Duas vagas",
  ...extra,
});
