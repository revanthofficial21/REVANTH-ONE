import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Build stamp shown in the app footer. Change on every real build.
const buildTime = new Date().toISOString().slice(0, 16).replace("T", " ");

export default defineConfig({
  plugins: [react()],
  define: {
    __REVANTH_BUILD__: JSON.stringify(buildTime),
    __REVANTH_VERSION__: JSON.stringify("0.1.0"),
  },
  server: {
    port: 5173,
    host: "127.0.0.1",
    strictPort: true,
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
