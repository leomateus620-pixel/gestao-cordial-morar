import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  canManageAgenciamentos,
  getUserDisplayName,
  getUserRoles,
  inputToPayload,
  jsonToBonusCandidate,
  jsonToBonusDetail,
  patchToPayload,
  rowToAgenciamento,
  rowToBonus,
  validateAgenciamentoInput,
  type AgenciamentoBonusCandidateJson,
  type AgenciamentoBonusDbRow,
  type AgenciamentoBonusDetailJson,
  type AgenciamentoDbRow,
} from "@/lib/agenciamentos/agenciamentos.server";
import type { AgenciamentoBonus, AgenciamentoInput } from "@/types/agenciamento";

export const listAgenciamentos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const roles = await getUserRoles(context.supabase, context.userId);
    const canManage = canManageAgenciamentos(roles);

    let query = context.supabase
      .from("agenciamentos")
      .select("*")
      .order("created_at", { ascending: false });

    if (!canManage) {
      query = query.or(`created_by.eq.${context.userId},corretor_id.eq.${context.userId}`);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => rowToAgenciamento(row as unknown as AgenciamentoDbRow));
  });

export const createAgenciamento = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: AgenciamentoInput) => data)
  .handler(async ({ data, context }) => {
    const roles = await getUserRoles(context.supabase, context.userId);
    const canManage = canManageAgenciamentos(roles);
    const userName = await getUserDisplayName(context.supabase, context.userId);
    const safeData = canManage ? data : { ...data, corretorId: context.userId, corretorNome: userName };

    validateAgenciamentoInput(safeData);

    const { data: inserted, error } = await context.supabase
      .from("agenciamentos")
      .insert(inputToPayload(safeData, context.userId, userName, canManage) as never)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return rowToAgenciamento(inserted as unknown as AgenciamentoDbRow);
  });

type UpdatePatch = Partial<AgenciamentoInput>;

export const updateAgenciamento = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string; patch: UpdatePatch }) => data)
  .handler(async ({ data, context }) => {
    const roles = await getUserRoles(context.supabase, context.userId);
    const canManage = canManageAgenciamentos(roles);
    const patch = patchToPayload(data.patch, canManage);

    const { data: currentRow } = await context.supabase
      .from("agenciamentos")
      .select("status,placa_foto_path")
      .eq("id", data.id)
      .maybeSingle();

    if ((currentRow as { status?: string } | null)?.status === "reprovado") {
      patch.reprovado_motivo = null;
      patch.reprovado_por_id = null;
      patch.reprovado_por_nome = null;
      patch.reprovado_em = null;
      if (patch.status === undefined || patch.status === "reprovado") {
        patch.status = "em_andamento";
      }
    }

    const { data: updated, error } = await context.supabase
      .from("agenciamentos")
      .update(patch as never)
      .eq("id", data.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    const previousPhoto = (currentRow as { placa_foto_path?: string | null } | null)?.placa_foto_path;
    if (previousPhoto && patch.placa_foto_path === null) {
      await context.supabase.storage.from("agenciamento-placa-photos").remove([previousPhoto]);
    }
    return rowToAgenciamento(updated as unknown as AgenciamentoDbRow);
  });

export const validateAgenciamentoFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string; validadoPorNome?: string }) => data)
  .handler(async ({ data, context }) => {
    const roles = await getUserRoles(context.supabase, context.userId);
    if (!canManageAgenciamentos(roles)) {
      throw new Error("Somente administradores e secretaria podem validar agenciamentos.");
    }

    const { data: updated, error } = await context.supabase
      .from("agenciamentos")
      .update({
        validado: true,
        status: "validado",
        validado_por_id: context.userId,
        validado_por_nome: data.validadoPorNome?.trim() || null,
        validado_em: new Date().toISOString(),
        reprovado_motivo: null,
        reprovado_por_id: null,
        reprovado_por_nome: null,
        reprovado_em: null,
      } as never)
      .eq("id", data.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return rowToAgenciamento(updated as unknown as AgenciamentoDbRow);
  });

export const rejectAgenciamentoFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string; motivo: string; reprovadoPorNome?: string }) => {
    const motivo = (data.motivo ?? "").trim();
    if (motivo.length < 3) throw new Error("Descreva o motivo da reprovação (mínimo 3 caracteres).");
    if (motivo.length > 500) throw new Error("O motivo deve ter no máximo 500 caracteres.");
    return { ...data, motivo };
  })
  .handler(async ({ data, context }) => {
    const roles = await getUserRoles(context.supabase, context.userId);
    if (!roles.includes("admin")) {
      throw new Error("Somente administradores podem reprovar agenciamentos.");
    }

    const { data: updated, error } = await context.supabase
      .from("agenciamentos")
      .update({
        validado: false,
        status: "reprovado",
        validado_por_id: null,
        validado_por_nome: null,
        validado_em: null,
        reprovado_motivo: data.motivo,
        reprovado_por_id: context.userId,
        reprovado_por_nome: data.reprovadoPorNome?.trim() || null,
        reprovado_em: new Date().toISOString(),
      } as never)
      .eq("id", data.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return rowToAgenciamento(updated as unknown as AgenciamentoDbRow);
  });

export const deleteAgenciamento = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("agenciamentos").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });




export const listAgenciamentoBonuses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data?: { includeCancelled?: boolean }) => data ?? {})
  .handler(async ({ data, context }) => {
    let query = context.supabase
      .from("agenciamento_bonuses")
      .select("*")
      .order("achieved_at", { ascending: false });

    if (!data.includeCancelled) {
      query = query.neq("status", "cancelada");
    }

    const [{ data: rows, error }, details] = await Promise.all([
      query,
      context.supabase.rpc("agenciamento_bonus_details"),
    ]);
    if (error) throw new Error(error.message);
    if (details.error) throw new Error(details.error.message);
    const detailById = new Map(
      ((details.data ?? []) as unknown as AgenciamentoBonusDetailJson[]).map((detail) => [
        detail.bonus_id,
        jsonToBonusDetail(detail),
      ]),
    );
    return (rows ?? []).map((row) => {
      const bonus = rowToBonus(row as unknown as AgenciamentoBonusDbRow);
      const detalhe = detailById.get(bonus.id);
      return detalhe ? { ...bonus, detalhe } : bonus;
    });
  });

export const listBonusSwapCandidates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { bonusId: string }) => z.object({ bonusId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("agenciamento_bonus_swap_candidates", {
      _bonus_id: data.bonusId,
    });
    if (error) throw new Error(error.message);
    return ((rows ?? []) as unknown as AgenciamentoBonusCandidateJson[]).map(jsonToBonusCandidate);
  });

const swapBonusItemInput = z.object({
  bonusId: z.string().uuid(),
  removidoId: z.string().uuid(),
  incluidoId: z.string().uuid(),
  motivo: z
    .string()
    .trim()
    .min(3, "Informe o motivo da troca (mínimo 3 caracteres).")
    .max(500, "O motivo deve ter no máximo 500 caracteres."),
});

/** Troca um imóvel de bonificação pendente; as regras ficam na função do banco. */
export const swapBonusItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: z.input<typeof swapBonusItemInput>) => {
    const parsed = swapBonusItemInput.safeParse(data);
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos.");
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    const { data: detail, error } = await context.supabase.rpc("agenciamento_bonus_swap_item", {
      _bonus_id: data.bonusId,
      _agenciamento_removido_id: data.removidoId,
      _agenciamento_incluido_id: data.incluidoId,
      _motivo: data.motivo,
    });
    if (error) throw new Error(error.message);
    return detail ? jsonToBonusDetail(detail as unknown as AgenciamentoBonusDetailJson) : null;
  });

export const updateAgenciamentoBonusStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string; status: AgenciamentoBonus["status"] }) => data)
  .handler(async ({ data, context }) => {
    const roles = await getUserRoles(context.supabase, context.userId);
    if (!roles.includes("admin")) {
      throw new Error("Somente administradores podem alterar bonificações.");
    }
    const { data: updated, error } = await context.supabase
      .from("agenciamento_bonuses")
      .update({ status: data.status } as never)
      .eq("id", data.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return rowToBonus(updated as unknown as AgenciamentoBonusDbRow);
  });
