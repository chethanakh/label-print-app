import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import type { Plugin } from "vite";

/** Build only: the dev server's hot reload needs inline scripts. */
const contentSecurityPolicy: Plugin = {
  name: "content-security-policy",
  apply: "build",
  transformIndexHtml: () => [
    {
      tag: "meta",
      attrs: {
        "http-equiv": "Content-Security-Policy",
        content: "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:",
      },
      injectTo: "head-prepend",
    },
  ],
};

export default defineConfig({
  main: {
    // Zod is bundled; koffi has a native binary, so it stays external.
    build: { externalizeDeps: { exclude: ["zod"] } },
  },
  preload: {},
  renderer: { plugins: [react(), tailwindcss(), contentSecurityPolicy] },
});
