import { describe, expect, it, vi } from "vitest";
import { PAGE_PATHS, servePage, wantsMarkdown } from "./markdown.js";

const MARKDOWN = "text/markdown; charset=utf-8";

/** A fake `ASSETS` binding that serves `files` by path and answers 404 for any other path. */
function fakeAssets(files, headers = {}) {
  return {
    fetch: vi.fn(async (request) => {
      const { pathname } = new URL(request.url);
      if (!(pathname in files)) return new Response("missing", { status: 404, headers: { "Content-Type": "text/html" } });
      const [type, body] = files[pathname];
      return new Response(request.method === "HEAD" ? null : body, { headers: { "Content-Type": type, ...headers } });
    }),
  };
}

const PAGES = {
  "/": ["text/html; charset=utf-8", "<h1>Home</h1>"],
  "/index.md": ["text/markdown", "# Home\n"],
  "/templates/": ["text/html; charset=utf-8", "<h1>Templates</h1>"],
  "/templates/index.md": ["text/markdown", "# Templates\n"],
  "/editor/": ["text/html; charset=utf-8", "<h1>Editor</h1>"],
};

const get = (path, accept, method = "GET") =>
  new Request(`https://demo.test${path}`, { method, headers: accept ? { Accept: accept } : {} });

const varyList = (response) => response.headers.get("Vary").split(",").map((value) => value.trim());

describe("PAGE_PATHS", () => {
  it("lists the four pages", () => {
    expect(PAGE_PATHS).toEqual(["/", "/openui-chat/", "/templates/", "/editor/"]);
  });
});

describe("wantsMarkdown", () => {
  it.each([
    ["text/markdown", true],
    ["TEXT/Markdown", true],
    ["text/html, text/markdown;q=0.9", true],
    ["text/markdown; q=1", true],
    ["text/markdown;q=0", false],
    ["text/markdown; q=0.0", false],
    ["text/html", false],
    ["text/*", false],
    ["*/*", false],
    ["", false],
    [null, false],
  ])("%j gives %s", (accept, wanted) => {
    expect(wantsMarkdown(accept)).toBe(wanted);
  });
});

describe("servePage", () => {
  it.each([
    ["/", "# Home\n"],
    ["/templates/", "# Templates\n"],
  ])("serves the index.md of %s as Markdown when it is accepted", async (path, body) => {
    const assets = fakeAssets(PAGES);
    const response = await servePage(get(path, "text/markdown"), assets);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(MARKDOWN);
    expect(varyList(response)).toContain("Accept");
    expect(await response.text()).toBe(body);
    expect(new URL(assets.fetch.mock.calls[0][0].url).pathname).toBe(`${path}index.md`);
  });

  it.each([
    ["/", "<h1>Home</h1>"],
    ["/templates/", "<h1>Templates</h1>"],
  ])("serves the page of %s without the header", async (path, body) => {
    const response = await servePage(get(path), fakeAssets(PAGES));

    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(varyList(response)).toContain("Accept");
    expect(await response.text()).toBe(body);
  });

  it("serves the page for q=0", async () => {
    const response = await servePage(get("/", "text/markdown;q=0, text/html"), fakeAssets(PAGES));

    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(await response.text()).toBe("<h1>Home</h1>");
  });

  it("falls back to the page when its index.md is missing", async () => {
    const assets = fakeAssets(PAGES);
    const response = await servePage(get("/editor/", "text/markdown"), assets);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(varyList(response)).toContain("Accept");
    expect(await response.text()).toBe("<h1>Editor</h1>");
    expect(assets.fetch).toHaveBeenCalledTimes(2);
  });

  it("negotiates HEAD", async () => {
    const assets = fakeAssets(PAGES);
    const response = await servePage(get("/", "text/markdown", "HEAD"), assets);

    expect(response.headers.get("Content-Type")).toBe(MARKDOWN);
    expect(assets.fetch.mock.calls[0][0].method).toBe("HEAD");
    expect(await response.text()).toBe("");
  });

  it("passes the request's headers to the index.md fetch", async () => {
    const assets = fakeAssets(PAGES);
    await servePage(new Request("https://demo.test/", { headers: { Accept: "text/markdown", "If-None-Match": '"x"' } }), assets);

    expect(assets.fetch.mock.calls[0][0].headers.get("If-None-Match")).toBe('"x"');
  });

  it.each([["text/markdown"], [undefined]])("keeps the asset's other headers with Accept %j", async (accept) => {
    const assets = fakeAssets(PAGES, { "Cache-Control": "public, max-age=0, must-revalidate", ETag: '"abc"' });
    const response = await servePage(get("/", accept), assets);

    expect(response.headers.get("Cache-Control")).toBe("public, max-age=0, must-revalidate");
    expect(response.headers.get("ETag")).toBe('"abc"');
  });

  it("adds Accept to an existing Vary once", async () => {
    const withVary = await servePage(get("/"), fakeAssets(PAGES, { Vary: "Accept-Encoding" }));
    const withAccept = await servePage(get("/"), fakeAssets(PAGES, { Vary: "accept" }));

    expect(withVary.headers.get("Vary")).toBe("Accept-Encoding, Accept");
    expect(withAccept.headers.get("Vary")).toBe("accept");
  });
});
