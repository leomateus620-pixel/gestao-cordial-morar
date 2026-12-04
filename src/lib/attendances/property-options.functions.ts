import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { signPhotoPaths } from "@/lib/imoveis/sign-photo-paths.server";
import {
  ATTENDANCE_PROPERTY_PAGE_SIZE,
  linkedPropertyOrderSchema,
} from "./linked-property-selection";

const brand = z.enum(["cordial", "morar"]);
const scope = z.object({
  agency: z.enum(["cordial", "morar", "ambas"]),
  purpose: z.enum(["compra", "aluguel", "ambos"]),
});

const card = z.object({
  id: z.uuid(),
  code: z.string().nullable(),
  codeBrand: brand.nullable(),
  matchedCode: z.string().optional(),
  matchedBrand: brand.optional(),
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

function withCover({ coverPath, ...property }: z.infer<typeof card>, urls?: Map<string, string>) {
  return { ...property, cover: (coverPath && urls?.get(coverPath)) || null };
}

export type AttendanceProperty = ReturnType<typeof withCover>;
export type AttendancePropertyLink = {
  linkId: string;
  role: "principal" | "secondary";
  property: AttendanceProperty | null;
};

function signCards(db: SupabaseClient<Database>, rows: (z.infer<typeof card> | null)[]) {
  return signPhotoPaths(
    db,
    rows.flatMap((r) => (r?.coverPath ? [r.coverPath] : [])),
    900,
  );
}

export const searchAttendanceProperties = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scope.extend({ term: z.string().max(120), offset: z.int().min(0).max(10000).default(0) }))
  .handler(async ({ data, context }) => {
    const response = await context.supabase.rpc("attendance_property_search_page", {
      p_agency: data.agency,
      p_purpose: data.purpose,
      p_term: data.term,
      p_offset: data.offset,
    });
    if (response.error) throw new Error("Não foi possível consultar o catálogo.");
    const found = card.array().parse(response.data);
    return {
      items: found.slice(0, ATTENDANCE_PROPERTY_PAGE_SIZE).map((row) => withCover(row)),
      hasMore: found.length > ATTENDANCE_PROPERTY_PAGE_SIZE,
    };
  });

export const getSimilarAttendanceProperties = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scope.extend({ id: z.uuid(), exclude: z.array(z.uuid()).max(6) }))
  .handler(async ({ data, context }): Promise<AttendanceProperty[]> => {
    const response = await context.supabase.rpc("attendance_property_similar", {
      p_agency: data.agency,
      p_purpose: data.purpose,
      p_id: data.id,
      p_exclude: data.exclude,
    });
    if (response.error) throw new Error("Não foi possível consultar imóveis semelhantes.");
    const rows = card.array().parse(response.data);
    const urls = await signCards(context.supabase, rows);
    return rows.map((row) => withCover(row, urls));
  });

export const getAttendancePropertyLinks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((id: string) => z.uuid().parse(id))
  .handler(async ({ data, context }): Promise<AttendancePropertyLink[]> => {
    const res = await context.supabase.rpc("attendance_linked_properties", { p_attendance: data });
    if (res.error) throw new Error("Não foi possível carregar os imóveis vinculados.");
    const links = z.array(z.object({
      linkId: z.uuid(), role: z.enum(["principal", "secondary"]), property: card.nullable(),
    })).parse(res.data);
    const urls = await signCards(context.supabase, links.map((link) => link.property));
    return links.map((link) => ({
      ...link,
      property: link.property && withCover(link.property, urls),
    }));
  });

export const checkAttendanceProperties = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(scope.extend({ attendanceId: z.uuid().nullable(), order: linkedPropertyOrderSchema }))
  .handler(async ({ data, context }) => {
    const res = await context.supabase.rpc("attendance_check_linked_properties", {
      p_attendance: data.attendanceId as string,
      p_agency: data.agency,
      p_purpose: data.purpose,
      p_order: data.order,
    });
    if (res.error) throw new Error("Não foi possível conferir os imóveis na nova imobiliária ou finalidade.");
    const eligible = z.array(z.object({ linkId: z.uuid().nullable(), property: card })).parse(res.data);
    const urls = await signCards(context.supabase, eligible.map((link) => link.property));
    return eligible.map(({ linkId, property }) => ({ linkId, property: withCover(property, urls) }));
  });
