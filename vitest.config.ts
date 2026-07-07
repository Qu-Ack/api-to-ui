import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Needed so @testing-library/react's built-in afterEach(cleanup) actually
    // registers (it only self-registers when `afterEach` is a real global).
    globals: true,
    // Harmless for non-DOM tests: jest-dom's matchers only touch DOM globals
    // when actually invoked, not at import time.
    setupFiles: ["@testing-library/jest-dom/vitest"],
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          include: ["packages/*/src/**/*.test.ts", "apps/*/src/**/*.test.ts"],
          exclude: ["apps/frontend-template/**", "apps/frontend/**"],
        },
      },
      {
        // React apps (frontend-template, frontend) need a DOM; everything
        // else (main-service, agent-backend-template, packages/*) stays
        // plain "node" (see the "node" project above).
        extends: true,
        test: {
          name: "dom",
          environment: "jsdom",
          include: [
            "apps/frontend-template/src/**/*.test.ts",
            "apps/frontend-template/src/**/*.test.tsx",
            "apps/frontend/src/**/*.test.ts",
            "apps/frontend/src/**/*.test.tsx",
          ],
        },
      },
    ],
  },
});
