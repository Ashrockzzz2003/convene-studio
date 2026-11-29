import { type ChildProcess, spawn } from "node:child_process";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

const HOSTED_API = "https://convene-api-u4i6xemyda-uc.a.run.app";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = process.env.CONVENE_API_ORIGIN || env.CONVENE_API_ORIGIN || HOSTED_API;

  return {
    plugins: [
      tanstackRouter({ target: "react", autoCodeSplitting: true }),
      react(),
      tailwindcss(),
      conveneAgentServer({
        cursorKey: process.env.CURSOR_API_KEY || env.CURSOR_API_KEY || "",
        apiOrigin: apiTarget,
        serviceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH || env.FIREBASE_SERVICE_ACCOUNT_PATH || "",
        envFile: env,
      }),
    ],
    define: {
      "import.meta.env.VITE_CONVENE_API_ORIGIN": JSON.stringify(apiTarget),
    },
    resolve: {
      alias: { "@": path.resolve(import.meta.dirname, "src") },
    },
    server: {
      port: 5173,
      // Same-origin proxy keeps convene_session a first-party cookie (Safari/Firefox
      // drop cross-site SameSite=None cookies). Production hosting must mirror this.
      proxy: {
        "/api": { target: apiTarget, changeOrigin: true, secure: true },
        "/agent/turn": {
          target: "http://127.0.0.1:8787",
          changeOrigin: true,
          timeout: 300_000,
          proxyTimeout: 300_000,
          configure(proxy) {
            proxy.on("proxyRes", (proxyRes) => {
              proxyRes.headers["cache-control"] = "no-cache, no-transform";
              proxyRes.headers["x-accel-buffering"] = "no";
            });
          },
        },
        "/agent/discard": {
          target: "http://127.0.0.1:8787",
          changeOrigin: true,
        },
        "/agent/thread": {
          target: "http://127.0.0.1:8787",
          changeOrigin: true,
        },
        "/agent/history": {
          target: "http://127.0.0.1:8787",
          changeOrigin: true,
        },
        // A run keeps going after the browser leaves. The page reads it back from here.
        "/agent/runs": {
          target: "http://127.0.0.1:8787",
          changeOrigin: true,
        },
        "/agent/stop": {
          target: "http://127.0.0.1:8787",
          changeOrigin: true,
        },
        "/agent/config": {
          target: "http://127.0.0.1:8787",
          changeOrigin: true,
        },
      },
    },
  };
});

const AGENT_MODEL_ENV_KEYS = [
  "CURSOR_AGENT_MODEL",
  "CURSOR_AGENT_MODEL_FAST",
  "CURSOR_AGENT_MODEL_CONTEXT",
  "CURSOR_AGENT_MODEL_REASONING",
  "CURSOR_AGENT_MODEL_EFFORT",
  "CURSOR_AGENT_MODEL_PARAMS",
  "CURSOR_AGENT_MODEL_THINKING",
] as const;

function agentModelEnv(fileEnv: Record<string, string>) {
  const picked: Record<string, string> = {};
  for (const key of AGENT_MODEL_ENV_KEYS) {
    const value = process.env[key] || fileEnv[key];
    if (value) picked[key] = value;
  }
  return picked;
}

/** Dev-only process that calls Cursor and displays image artifacts. The page stays on Vite; only the agent routes are proxied. */
function conveneAgentServer({
  cursorKey,
  apiOrigin,
  serviceAccountPath,
  envFile,
}: {
  cursorKey: string;
  apiOrigin: string;
  serviceAccountPath: string;
  envFile: Record<string, string>;
}): Plugin {
  let child: ChildProcess | undefined;
  return {
    name: "convene-agent-server",
    configureServer(server) {
      if (process.env.VITEST || child) return;
      child = spawn(process.execPath, ["agent/server.mjs"], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          ...agentModelEnv(envFile),
          AGENT_PORT: "8787",
          CONVENE_API_ORIGIN: apiOrigin,
          CURSOR_API_KEY: cursorKey,
          FIREBASE_SERVICE_ACCOUNT_PATH: serviceAccountPath,
        },
        stdio: "inherit",
      });
      const stop = () => {
        child?.kill();
        child = undefined;
      };
      server.httpServer?.on("close", stop);
    },
  };
}
