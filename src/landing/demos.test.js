import { describe, expect, it } from "vitest";
import { DEMOS, searchFor, selectedDemo } from "./demos.js";

describe("selectedDemo", () => {
  it.each([
    ["?demo=chat", "chat"],
    ["?demo=templates", "templates"],
    ["?demo=editor", "editor"],
  ])("selects the demo %s names", (search, id) => {
    expect(selectedDemo(search).id).toBe(id);
  });

  it.each([[""], ["?demo="], ["?demo=playground"], ["?other=1"]])("falls back to Prompt to PDF for %j", (search) => {
    expect(selectedDemo(search)).toBe(DEMOS[0]);
    expect(DEMOS[0].name).toBe("Prompt to PDF");
  });
});

describe("searchFor", () => {
  it("sets demo and keeps the other parameters", () => {
    expect(searchFor("?utm_source=x&demo=chat", "editor")).toBe("?utm_source=x&demo=editor");
    expect(searchFor("", "templates")).toBe("?demo=templates");
  });
});

describe("DEMOS", () => {
  it("names each demo's API call and page", () => {
    expect(DEMOS.map(({ id, method, path, href }) => [id, `${method} ${path}`, href])).toEqual([
      ["chat", "POST /v1/convert", "/openui-chat/"],
      ["templates", "POST /v1/render", "/templates/"],
      ["editor", "POST /v1/convert", "/editor/"],
    ]);
  });
});
