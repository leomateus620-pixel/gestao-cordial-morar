import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/site-morar-administracao")({
  beforeLoad: () => {
    throw redirect({
      to: "/painel-administrativo",
      search: { contexto: "morar", area: "operacao" },
    });
  },
});
