import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        gate: "gate.html",
      },
    },
  },
  server: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      "/healthz": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      "/r": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        bypass(req) {
          const url = req.url ?? "";
          const acceptsHtml = (req.headers.accept ?? "").includes("text/html");
          if (req.method === "GET" && acceptsHtml && !url.includes("format=json")) {
            return "/index.html";
          }
        },
      },
    },
  },
});
