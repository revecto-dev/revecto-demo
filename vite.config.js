import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  plugins: [react(), cloudflare({ configPath: process.env.WRANGLER_CONFIG })],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
