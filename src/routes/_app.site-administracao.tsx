import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/site-administracao")({
  beforeLoad: () => {
    throw redirect({
      to: "/painel-administrativo",
      search: { contexto: "cordial", area: "operacao" },
    });
  },
});
