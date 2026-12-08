const REPO = "https://github.com/revecto-dev/revecto-demo";
const file = (path) => `${REPO}/blob/main/${path}`;
const folder = (path) => `${REPO}/tree/main/${path}`;

export const API_KEY_URL = "https://app.revecto.dev";
export const DOCS_URL = "https://docs.revecto.dev";
export const REPO_URL = REPO;

/** Each demo's source on GitHub: the page, then the Worker route that makes its API call. */
export const SOURCES = {
  chat: [
    { label: "page", href: file("src/App.jsx") },
    { label: "Worker", href: file("worker/chat.js") },
    { label: "API call", href: file("worker/render-pdf.js") },
  ],
  templates: [
    { label: "page", href: folder("src/templates") },
    { label: "Worker", href: file("worker/templates.js") },
    { label: "templates", href: folder("document-templates") },
  ],
  editor: [
    { label: "page", href: folder("src/editor") },
    { label: "Worker", href: file("worker/playground.js") },
  ],
};
