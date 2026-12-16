import { describe, expect, it, vi } from "vitest";
import { markdownPages } from "../scripts/markdown-pages.js";

const MAIN_PAGE = `<!doctype html><html><head><title>Landing</title><meta name="description" content="Landing page"></head>
<body><div id="root"><main><h1>Revecto PDF API demos</h1><p><a href="https://app.revecto.dev/">Get an API key</a></p></main></div></body></html>`;
const EMPTY_PAGE = `<!doctype html><html><head><title>T</title><meta name="description" content="D"></head>
<body><div id="root"></div></body></html>`;

const asset = (fileName, source) => ({ type: "asset", fileName, source });

/** Runs the plugin's `generateBundle` handler on `bundle` and gives the files it emitted. */
function emitted(bundle) {
  const emitFile = vi.fn();
  markdownPages().generateBundle.handler.call({ emitFile }, {}, bundle);
  return emitFile;
}

describe("markdownPages", () => {
  it("applies to the client environment only", () => {
    const plugin = markdownPages();

    expect(plugin.applyToEnvironment({ name: "client" })).toBe(true);
    expect(plugin.applyToEnvironment({ name: "ssr" })).toBe(false);
    expect(plugin.applyToEnvironment({ name: "revecto_demo_hosted" })).toBe(false);
  });

  it("runs after the other generateBundle hooks", () => {
    expect(markdownPages().generateBundle.order).toBe("post");
  });

  it("emits one index.md per page and ignores every other entry", () => {
    const emitFile = emitted({
      "index.html": asset("index.html", MAIN_PAGE),
      "openui-chat/index.html": asset("openui-chat/index.html", EMPTY_PAGE),
      "templates/index.html": asset("templates/index.html", EMPTY_PAGE),
      "editor/index.html": asset("editor/index.html", new TextEncoder().encode(EMPTY_PAGE)),
      "other/index.html": asset("other/index.html", EMPTY_PAGE),
      "assets/index.js": { type: "chunk", fileName: "assets/index.js", code: "" },
    });

    expect(emitFile).toHaveBeenCalledTimes(4);
    expect(emitFile.mock.calls.map(([file]) => [file.type, file.fileName])).toEqual([
      ["asset", "index.md"],
      ["asset", "openui-chat/index.md"],
      ["asset", "templates/index.md"],
      ["asset", "editor/index.md"],
    ]);
    for (const [{ source }] of emitFile.mock.calls) {
      expect(source).toMatch(/^\S/);
      expect(source).toMatch(/[^\n]\n$/);
    }
  });

  it("converts the <main> of #root", () => {
    const [[{ source }]] = emitted({ "index.html": asset("index.html", MAIN_PAGE) }).mock.calls;

    expect(source.startsWith("# Revecto PDF API demos")).toBe(true);
    expect(source).toContain("[Get an API key](https://app.revecto.dev/)");
  });

  it("gives the title and meta description when #root holds no <main>", () => {
    const [[{ source }]] = emitted({ "templates/index.html": asset("templates/index.html", EMPTY_PAGE) }).mock.calls;

    expect(source).toBe("# T\n\nD\n");
  });
});
