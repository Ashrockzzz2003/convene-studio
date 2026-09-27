import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const HOSTED_API = "https://convene-api-u4i6xemyda-uc.a.run.app";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = env.CONVENE_API_ORIGIN || HOSTED_API;

  return {
    plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react(), tailwindcss()],
    resolve: {
      alias: { "@": path.resolve(import.meta.dirname, "src") },
    },
    server: {
      port: 5173,
      // Same-origin proxy keeps convene_session a first-party cookie (Safari/Firefox
      // drop cross-site SameSite=None cookies). Production hosting must mirror this.
      proxy: {
        "/api": { target: apiTarget, changeOrigin: true, secure: true },
      },
    },
  };
});
