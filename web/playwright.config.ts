import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:4173" },
  webServer: [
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
