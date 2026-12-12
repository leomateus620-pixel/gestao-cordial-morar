import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { RequireModuleAccess } from "@/components/auth/RequireModuleAccess";
import { useSession } from "@/lib/auth-mock";
import { isAdminUser } from "@/lib/access-control";
import { AdministrativePanel } from "@/components/site-admin/AdministrativePanel";
import { SystemSettings } from "@/components/site-admin/SystemSettings";
import { CordialSiteOperations } from "@/components/site-admin/CordialSiteOperations";
import { MorarSiteOperations } from "@/components/site-admin/MorarSiteOperations";

const searchSchema = z.object({
  contexto: z.enum(["cordial", "morar", "sistema"]).optional().catch(undefined),
  area: z.enum(["exibicao", "destaques", "busca", "operacao"]).optional().catch(undefined),
});

export const Route = createFileRoute("/_app/painel-administrativo")({
  validateSearch: (search) => searchSchema.parse(search),
  head: () => ({
    meta: [
      { title: "Painel administrativo — Gestão Cordial" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: () => (
    <RequireModuleAccess module="configuracoes">
      <AdministrativePanelRoute />
    </RequireModuleAccess>
  ),
});

function AdministrativePanelRoute() {
  const admin = isAdminUser(useSession());
  const navigate = useNavigate({ from: Route.fullPath });
  const search = Route.useSearch();
  return (
    <AdministrativePanel
      admin={admin}
      selectedContext={search.contexto}
      area={search.area ?? "exibicao"}
      navigate={(contexto, area) => {
        void navigate({ search: { contexto, area }, resetScroll: false });
      }}
      system={<SystemSettings />}
      operations={{ cordial: <CordialSiteOperations />, morar: <MorarSiteOperations /> }}
    />
  );
}
