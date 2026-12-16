import { createHash } from "node:crypto";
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
  '</.well-known/api-catalog>; rel="api-catalog"',
  '<https://docs.revecto.dev/openapi.json>; rel="service-desc"; type="application/vnd.oai.openapi+json"',
  '<https://docs.revecto.dev/>; rel="service-doc"',
  '</index.md>; rel="alternate"; type="text/markdown"',
].join(", ");
const SKILL_SHA256 = "0995a8000e57ad43ed88d8dcf84ea3217dc92fdcf63d32929e91ae3ad554574a";
const readJson = (path) => JSON.parse(read(path));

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
  const rules = headerRules(read("public/_headers"));

  it("links / to the API catalog, OpenAPI document, docs and its Markdown", () => {
    expect(rules.get("/")).toEqual([`Link: ${LINK}`]);
  });

  it("serves the API catalog as a linkset", () => {
    expect(rules.get("/.well-known/api-catalog")).toEqual([
      'Content-Type: application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"',
    ]);
  });

  it("lets any origin read the AI catalog", () => {
    expect(rules.get("/.well-known/ai-catalog.json")).toEqual(["Access-Control-Allow-Origin: *"]);
  });

  it("puts the new rules after / and keeps /* first", () => {
    expect([...rules.keys()]).toEqual(["/*", "/", "/.well-known/api-catalog", "/.well-known/ai-catalog.json"]);
  });
});

describe(".well-known/api-catalog", () => {
  const catalog = readJson("public/.well-known/api-catalog");

  it("describes the API in each region", () => {
    expect(catalog).toEqual({
      linkset: ["eu", "us", "apac"].map((region) => ({
        anchor: `https://api.${region}.revecto.dev`,
        "service-desc": [{ href: "https://docs.revecto.dev/openapi.json", type: "application/vnd.oai.openapi+json" }],
        "service-doc": [{ href: "https://docs.revecto.dev/", type: "text/html" }],
        status: [{ href: `https://api.${region}.revecto.dev/health`, type: "application/json" }],
      })),
    });
  });
});

describe(".well-known/ai-catalog.json", () => {
  const catalog = readJson("public/.well-known/ai-catalog.json");

  it("names the demo host and its three entries", () => {
    expect(catalog).toEqual({
      specVersion: "1.0",
      host: { displayName: "Revecto", identifier: "did:web:demo.revecto.dev" },
      entries: [
        {
          identifier: "urn:air:demo.revecto.dev:api:revecto",
          displayName: "Revecto API",
          type: "application/vnd.oai.openapi+json",
          url: "https://docs.revecto.dev/openapi.json",
          representativeQueries: [
            "convert HTML to PDF over an HTTP API",
            "render a PDF from a template and JSON data",
            "generate an invoice PDF from HTML",
          ],
        },
        {
          identifier: "urn:air:demo.revecto.dev:skill:revecto",
          displayName: "Revecto agent skill",
          type: "application/agent-skills+json",
          url: `${ORIGIN}/.well-known/agent-skills/index.json`,
          representativeQueries: ["how do I generate a PDF from HTML with an API key", "which endpoint renders a template to PDF"],
        },
        {
          identifier: "urn:air:demo.revecto.dev:docs:revecto",
          displayName: "Revecto documentation",
          type: "text/plain",
          url: "https://docs.revecto.dev/llms.txt",
          representativeQueries: ["Revecto API authentication", "Revecto plans and rate limits", "Revecto template syntax"],
        },
      ],
    });
  });
});

describe(".well-known/agent-skills", () => {
  const index = readJson("public/.well-known/agent-skills/index.json");
  const skill = readFileSync(join(ROOT, "public/.well-known/agent-skills/revecto/SKILL.md"));

  it("lists the revecto skill", () => {
    expect(index).toEqual({
      $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
      skills: [
        {
          name: "revecto",
          type: "skill-md",
          description: "Convert HTML to PDF, or render a saved template with JSON data to PDF, through the Revecto HTTP API.",
          url: `${ORIGIN}/.well-known/agent-skills/revecto/SKILL.md`,
          digest: `sha256:${SKILL_SHA256}`,
        },
      ],
    });
  });

  it("matches the SKILL.md digest", () => {
    const digest = createHash("sha256").update(skill).digest("hex");
    expect(digest).toBe(SKILL_SHA256);
    expect(index.skills[0].digest).toBe(`sha256:${digest}`);
  });
});

describe("README", () => {
  const readme = read("README.md");

  it("tells forks which files name demo.revecto.dev", () => {
    expect(readme).toContain(
      "`public/robots.txt`, `public/sitemap.xml` and the files in `public/.well-known/` name demo.revecto.dev, and the `Link` header in `public/_headers` points to the Revecto API. Change them to your own host, or delete them, before you deploy.",
    );
    expect(readme).not.toContain("`public/robots.txt` and `public/sitemap.xml` name demo.revecto.dev");
  });
});
