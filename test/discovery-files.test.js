import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

const ORIGIN = "https://demo.revecto.dev";
const PAGES = ["/", "/openui-chat/", "/templates/", "/editor/"];
const ENTRY_FILES = ["./index.html", "./openui-chat/index.html", "./templates/index.html", "./editor/index.html"];
const LINK = [
  '<https://www.revecto.dev/.well-known/api-catalog>; rel="api-catalog"',
  '<https://docs.revecto.dev/openapi.json>; rel="service-desc"; type="application/vnd.oai.openapi+json"',
  '<https://docs.revecto.dev/>; rel="service-doc"',
].join(", ");

/** The `_headers` rules as a map of path to header lines. */
function headerRules(text) {
  const rules = new Map();
  let current = null;
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue;
    if (/^\s/.test(line)) rules.get(current).push(line.trim());
    else rules.set((current = line.trim()), []);
  }
  return rules;
}

describe("robots.txt", () => {
  const lines = read("public/robots.txt").split("\n");

  it("holds exactly the crawl rules", () => {
    expect(lines).toEqual([
      "User-agent: *",
      "Allow: /",
      "Content-Signal: search=yes, ai-input=yes, ai-train=yes",
      "",
      `Sitemap: ${ORIGIN}/sitemap.xml`,
      "",
    ]);
  });

  it("puts Content-Signal inside the User-agent: * group", () => {
    const group = lines.slice(lines.indexOf("User-agent: *"), lines.indexOf(""));
    expect(group.some((line) => line.startsWith("Content-Signal:"))).toBe(true);
  });

  it("points to the sitemap", () => {
    const sitemap = lines.find((line) => line.startsWith("Sitemap:"));
    expect(sitemap.slice("Sitemap:".length).trim()).toBe(`${ORIGIN}/sitemap.xml`);
  });
});

describe("sitemap.xml", () => {
  const locs = [...read("public/sitemap.xml").matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, loc]) => loc);

  it("lists the four pages in order", () => {
    expect(locs).toEqual(PAGES.map((page) => ORIGIN + page));
  });

  it.each(PAGES)("has an entry file for %s", (page) => {
    expect(existsSync(join(ROOT, page, "index.html"))).toBe(true);
  });

  it("matches the page entries of vite.config.js", () => {
    const entries = [...read("vite.config.js").matchAll(/page\("(\.\/[^"]*index\.html)"\)/g)].map(([, path]) => path);
    expect(new Set(entries)).toEqual(new Set(ENTRY_FILES));
    expect(entries).toHaveLength(ENTRY_FILES.length);
  });
});

describe("_headers", () => {
  it("links / to the API catalog, OpenAPI document and docs", () => {
    expect(headerRules(read("public/_headers")).get("/")).toEqual([`Link: ${LINK}`]);
  });
});
