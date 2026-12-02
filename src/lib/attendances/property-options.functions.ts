import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { signPhotoPaths } from "@/lib/imoveis/sign-photo-paths.server";

const scope = z.object({
  agency: z.enum(["cordial", "morar", "ambas"]),
  purpose: z.enum(["compra", "aluguel", "ambos"]),
});
const query = z.discriminatedUnion("mode", [
  scope.extend({ mode: z.literal("search"), term: z.string().max(120) }),
  scope.extend({ mode: z.literal("property"), id: z.string().uuid() }),
  scope.extend({ mode: z.literal("similar"), id: z.string().uuid() }),
]);
const card = z.object({
  id: z.string(),
  code: z.string().nullable(),
  title: z.string(),
  type: z.string().nullable(),
  operation: z.enum(["venda", "aluguel"]),
  price: z.number().nullable(),
  district: z.string().nullable(),
  city: z.string().nullable(),
  area: z.number().nullable(),
  unit: z.string(),
  rooms: z.number().nullable(),
  parking: z.number().nullable(),
  reasons: z.array(z.string()).default([]),
  coverPath: z.string().nullable(),
});
function withCover({ coverPath, ...property }: z.infer<typeof card>, urls: Map<string, string>) {
  return { ...property, cover: (coverPath && urls.get(coverPath)) || null };
}
export type AttendanceProperty = ReturnType<typeof withCover>;
export type AttendancePropertyLink = { linkId: string; property: AttendanceProperty | null };

export const getAttendanceProperties = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof query>) => query.parse(input))
  .handler(async ({ data, context }): Promise<AttendanceProperty[]> => {
    const args = { p_agency: data.agency, p_purpose: data.purpose };
    const response =
      data.mode === "similar"
        ? await context.supabase.rpc("attendance_property_similar", { ...args, p_id: data.id })
        : await context.supabase.rpc("attendance_property_search", {
            ...args,
            ...(data.mode === "property" ? { p_id: data.id } : { p_term: data.term }),
          });
    if (response.error) throw new Error("Não foi possível consultar o catálogo.");
    const rows = card.array().parse(response.data);
    const urls =
      data.mode === "search"
        ? new Map<string, string>()
        : await signPhotoPaths(
            context.supabase,
            rows.flatMap((r) => (r.coverPath ? [r.coverPath] : [])),
            900,
          );
    return rows.map((row) => withCover(row, urls));
  });

export const getAttendancePropertyLinks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((id: string) => z.string().uuid().parse(id))
  .handler(async ({ data, context }): Promise<AttendancePropertyLink[]> => {
    const res = await context.supabase.rpc("attendance_property_links", { p_attendance: data });
    if (res.error) throw new Error("Não foi possível carregar as alternativas salvas.");
    const links = z
      .array(z.object({ linkId: z.string(), property: card.nullable() }))
      .parse(res.data);
    const urls = await signPhotoPaths(
      context.supabase,
      links.flatMap((l) => (l.property?.coverPath ? [l.property.coverPath] : [])),
      900,
    );
    return links.map((l) => ({
      linkId: l.linkId,
      property: l.property && withCover(l.property, urls),
    }));
  });
