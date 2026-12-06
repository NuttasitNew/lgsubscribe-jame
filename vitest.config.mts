import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

/**
 * @why Keep half the cores free when several projects test at once (VITEST_MAX_WORKERS overrides).
 * @why Other sessions keep git worktrees in .claude/; their copies of the tests must not run here.
 */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./test/setup.ts"],
    exclude: [...configDefaults.exclude, ".claude/**"],
    maxWorkers: "50%",
  },
});
