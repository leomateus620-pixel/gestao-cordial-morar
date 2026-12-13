import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));
// Only these fixtures can answer a request in the browser run. The CSP is a second boundary.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: { entries: ["tests/operacao/preview.html"] },
  resolve: {
    alias: [
      { find: "@tanstack/react-start", replacement: path("../marketing/server-shim.ts") },
      {
        find: /^(.*\/)?(ads|action-permissions|entity-insights|entity-report|webhook-status|drafts|google-drafts|billing|campaign-inventory|publishing-assets|reports|leads-admin|marketing|google-overview|leadgen|leads|imoveis)\.functions$/,
        replacement: path("../marketing/transport-fixture.ts"),
      },
      {
        find: /^(.*\/)?[\w-]+\.functions$/,
        replacement: path("../atendimentos/transport-fixture.ts"),
      },
      {
        find: /^(.*\/)?(auth-mock|useHydrateCorretores|use-assistant|useGlobalSearch)$/,
        replacement: path("session.ts"),
      },
      {
        find: /^(.*\/)?(SiteSyncPanel|CatalogHeaderControls|notification-bell|NotificationCenter|NotificationTransientRegion|AgentWorkspace|RichResults|RecordTimelineDrawer)$/,
        replacement: path("shell.tsx"),
      },
      { find: "@/store/app-store", replacement: path("../atendimentos/store-fixture.ts") },
      { find: "@", replacement: path("../../src") },
    ],
  },
  server: { host: "127.0.0.1", port: 5183, strictPort: true },
});
