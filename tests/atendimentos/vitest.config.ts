import { defineConfig } from "vitest/config";
export default defineConfig({
  envDir: false,
  test: {
    include: ["tests/atendimentos/*.vitest.ts"],
    environment: "node",
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
  },
});
