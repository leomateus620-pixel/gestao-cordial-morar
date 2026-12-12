import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/configuracoes")({
  beforeLoad: () => {
    throw redirect({
      to: "/painel-administrativo",
      search: { contexto: "sistema", area: "exibicao" },
    });
  },
});
