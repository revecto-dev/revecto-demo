import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { API_KEY_URL, DOCS_URL } from "../links.js";
import { DEMOS } from "./demos.js";

const page = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const root = page("index.html").match(/<div id="root">([\s\S]*?)<\/div>/)[1];

describe("index.html", () => {
  it("carries the landing's headline, actions and demo links before the script runs", () => {
    expect(root).toContain("<h1>Try the API. Get the PDF.</h1>");
    expect(root).toContain(`<a href="${API_KEY_URL}">Get an API key</a>`);
    expect(root).toContain(`<a href="${DOCS_URL}">Read the docs</a>`);
    for (const demo of DEMOS) {
      expect(root).toContain(`<li><a href="${demo.href}">${demo.name}</a>: ${demo.line}</li>`);
    }
  });

  it.each(["index.html", "templates/index.html", "editor/index.html", "openui-chat/index.html"])(
    "gives %s a description of 120 to 160 characters",
    (path) => {
      const description = page(path).match(/<meta name="description" content="([^"]*)"/)[1];
      expect(description.length).toBeGreaterThanOrEqual(120);
      expect(description.length).toBeLessThanOrEqual(160);
    },
  );
});
