import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL(".", import.meta.url));
const EDITOR_PACKAGE = /^(@uiw\/|@codemirror\/|@lezer\/|codemirror(\/|$))/;

const sources = readdirSync(SRC, { recursive: true })
  .filter((file) => /\.jsx?$/.test(file) && !/\.test\.jsx?$/.test(file))
  .map((file) => ({ file, specifiers: importSpecifiers(readFileSync(`${SRC}${file}`, "utf8")) }));

function importSpecifiers(code) {
  return [...code.matchAll(/(?:\bimport\b|\bexport\b)[^"'`;]*?\bfrom\s*["']([^"']+)["']|\bimport\s*\(?\s*["']([^"']+)["']/g)].map(
    ([, from, bare]) => from ?? bare,
  );
}

describe("bundle boundary", () => {
  it("finds the editor's imports", () => {
    const editor = sources.find(({ file }) => file === "playground/code-editor.jsx");

    expect(editor.specifiers).toContain("@uiw/react-codemirror");
    expect(editor.specifiers).toContain("@codemirror/view");
  });

  it("imports CodeMirror only in the playground editor", () => {
    const importers = sources.filter(({ specifiers }) => specifiers.some((specifier) => EDITOR_PACKAGE.test(specifier)));

    expect(importers.map(({ file }) => file)).toEqual(["playground/code-editor.jsx"]);
  });

  it("imports the editor only from the playground", () => {
    const importers = sources.filter(({ specifiers }) => specifiers.some((specifier) => /(^|\/)code-editor\.jsx$/.test(specifier)));

    expect(importers.length).toBeGreaterThan(0);
    expect(importers.every(({ file }) => file.startsWith("playground/"))).toBe(true);
  });
});
