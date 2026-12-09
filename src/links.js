export const API_KEY_URL = "https://app.revecto.dev";
export const DOCS_URL = "https://docs.revecto.dev";
export const REPO_URL = "https://github.com/revecto-dev/revecto-examples";

const example = (folder) => `${REPO_URL}/tree/main/${folder}`;

/** Each demo's runnable example on GitHub, labelled by its stack. */
export const EXAMPLES = {
  chat: { label: "Next.js", href: example("prompt-to-pdf") },
  templates: { label: "Vite + Express", href: example("template-gallery") },
  editor: { label: "Vite + Hono on Workers", href: example("template-editor") },
};
