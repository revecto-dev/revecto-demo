import { describe, expect, it } from "vitest";
import { EXAMPLES, REPO_URL } from "./links.js";

describe("EXAMPLES", () => {
  it("points each demo at its runnable example on main", () => {
    expect(EXAMPLES).toEqual({
      chat: { label: "Next.js", href: "https://github.com/revecto-dev/revecto-examples/tree/main/prompt-to-pdf" },
      templates: {
        label: "Vite + Express",
        href: "https://github.com/revecto-dev/revecto-examples/tree/main/template-gallery",
      },
      editor: {
        label: "Vite + Hono on Workers",
        href: "https://github.com/revecto-dev/revecto-examples/tree/main/template-editor",
      },
    });
  });

  it("links the repository button to the examples repository", () => {
    expect(REPO_URL).toBe("https://github.com/revecto-dev/revecto-examples");
  });
});
