import { describe, expect, it } from "vitest";
import { SOURCES } from "./links.js";

const REPO = "https://github.com/revecto-dev/revecto-demo";

describe("SOURCES", () => {
  it("points each demo at its page and its Worker route on main", () => {
    expect(SOURCES).toEqual({
      chat: [
        { label: "page", href: `${REPO}/blob/main/src/App.jsx` },
        { label: "Worker", href: `${REPO}/blob/main/worker/chat.js` },
        { label: "API call", href: `${REPO}/blob/main/worker/render-pdf.js` },
      ],
      templates: [
        { label: "page", href: `${REPO}/tree/main/src/templates` },
        { label: "Worker", href: `${REPO}/blob/main/worker/templates.js` },
        { label: "templates", href: `${REPO}/tree/main/document-templates` },
      ],
      editor: [
        { label: "page", href: `${REPO}/tree/main/src/editor` },
        { label: "Worker", href: `${REPO}/blob/main/worker/playground.js` },
      ],
    });
  });
});
