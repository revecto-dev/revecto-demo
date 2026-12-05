import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";

const page = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  base: "/",
  plugins: [react(), cloudflare({ configPath: process.env.WRANGLER_CONFIG })],
  // The pages go on the client environment only: the top-level `build` is also the Worker build's default.
  environments: {
    client: {
      build: {
        rolldownOptions: {
          input: {
            index: page("./index.html"),
            "openui-chat": page("./openui-chat/index.html"),
            templates: page("./templates/index.html"),
            playground: page("./playground/index.html"),
          },
        },
      },
    },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
