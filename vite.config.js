import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { markdownPages } from "./scripts/markdown-pages.js";

const page = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  base: "/",
  plugins: [react(), tailwindcss(), cloudflare({ configPath: process.env.WRANGLER_CONFIG }), markdownPages()],
  resolve: { alias: { "@": page("./src") } },
  // The pages go on the client environment only: the top-level `build` is also the Worker build's default.
  environments: {
    client: {
      build: {
        // Fonts stay files: the CSP allows fonts from the site's origin only, not `data:` URLs.
        assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
        rolldownOptions: {
          input: {
            index: page("./index.html"),
            "openui-chat": page("./openui-chat/index.html"),
            templates: page("./templates/index.html"),
            editor: page("./editor/index.html"),
          },
        },
      },
    },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
