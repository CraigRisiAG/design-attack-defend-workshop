import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "path";

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { "/api": process.env.API_URL ?? "http://localhost:8000" } },
  build: {
    rollupOptions: {
      input: {
        index: resolve(__dirname, "index.html"),
        developer: resolve(__dirname, "developer.html"),
        configurator: resolve(__dirname, "configurator.html"),
        attacklab: resolve(__dirname, "attacklab.html"),
        exercise4: resolve(__dirname, "exercise4.html"),
      },
    },
  },
});
