import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Build stamp shown in the app footer. Change on every real build.
const buildTime = new Date().toISOString().slice(0, 16).replace("T", " ");

export default defineConfig({
  plugins: [react()],
  define: {
    __REVANTH_BUILD__: JSON.stringify(buildTime),
    __REVANTH_VERSION__: JSON.stringify("0.3.1"),
  },
  server: {
    port: 5173,
    host: "127.0.0.1",
    strictPort: true,
    // Do not send Access-Control-Allow-Origin from the dev server. Without
    // this, any website open in the same browser can read what the dev server
    // serves (GHSA-67mh-4wv8-2f99 in the bundled esbuild/vite dev chain).
    cors: false,
    proxy: {
      // The browser calls /api/... and Vite forwards it to the backend.
      // No CORS problem in development, and no backend URL in the bundle.
      "/api": {
        target: "http://127.0.0.1:5050",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    chunkSizeWarningLimit: 700,
  },
});
