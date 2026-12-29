import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import checker from "vite-plugin-checker";

export default defineConfig(({ mode }) => ({
  plugins: [
    vue(),
    mode !== "test" &&
      checker({
        vueTsc: true,
        eslint: { lintCommand: "eslint ." },
        enableBuild: false,
      }),
  ],
  server: { proxy: { "/ws/": { target: "ws://localhost:8080", ws: true } } },
}));
