import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.BASE_URL;

export default defineConfig({
  testDir: "e2e",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: baseURL ?? "http://localhost:4173",
  },
  webServer: baseURL
    ? undefined
    : [
        {
          command: "node ../server/src/index.ts",
          port: 8080,
          reuseExistingServer: !process.env.CI,
        },
        {
          command: "vite build && vite preview --strictPort",
          port: 4173,
          reuseExistingServer: !process.env.CI,
        },
      ],
});
