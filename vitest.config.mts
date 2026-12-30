import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": root,
      "server-only": `${root}test/server-only-stub.ts`,
    },
  },
  test: {
    env: { CRM_DB_PATH: ":memory:" },
    include: ["lib/**/*.test.ts"],
  },
});
