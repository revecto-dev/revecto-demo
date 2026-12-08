import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL(".", import.meta.url));
const EDITOR_PACKAGE = /^(@uiw\/|@codemirror\/|@lezer\/|codemirror(\/|$))/;
const ENTRIES = { chat: "main.jsx", landing: "landing/main.jsx", templates: "templates/main.jsx", editor: "editor/main.jsx" };
const EXTENSIONS = ["", ".js", ".jsx", ".ts", ".tsx"];

const files = readdirSync(SRC, { recursive: true }).filter((file) => /\.[jt]sx?$/.test(file) && !/\.test\.[jt]sx?$/.test(file));

function importSpecifiers(code) {
  return [...code.matchAll(/(?:\bimport\b|\bexport\b)[^"'`;]*?\bfrom\s*["']([^"']+)["']|\bimport\s*\(?\s*["']([^"']+)["']/g)].map(
    ([, from, bare]) => from ?? bare,
  );
}

const specifiers = Object.fromEntries(files.map((file) => [file, importSpecifiers(readFileSync(join(SRC, file), "utf8"))]));

/** The src file a relative or `@/` specifier names, or null for a package or a file outside src. */
function resolveLocal(from, specifier) {
  const base = specifier.startsWith("@/")
    ? join(SRC, specifier.slice(2))
    : specifier.startsWith(".")
      ? resolve(dirname(join(SRC, from)), specifier.split("?")[0])
      : null;
  if (base === null) return null;
  for (const extension of EXTENSIONS) {
    const path = base + extension;
    if (existsSync(path) && statSync(path).isFile()) {
      const file = relative(SRC, path);
      return file.startsWith("..") ? null : file;
    }
  }
  return null;
}

/** Every src file an entry loads, itself included. */
function reachable(entry) {
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file) || !specifiers[file]) return;
    seen.add(file);
    for (const specifier of specifiers[file]) {
      const next = resolveLocal(file, specifier);
      if (next) visit(next);
    }
  };
  visit(entry);
  return seen;
}

const importsCodeMirror = (file) => specifiers[file].some((specifier) => EDITOR_PACKAGE.test(specifier));

describe("bundle boundary", () => {
  it("finds the code editor's CodeMirror imports", () => {
    expect(specifiers["components/ui/code-editor.tsx"]).toContain("@uiw/react-codemirror");
    expect(specifiers["components/ui/code-editor.tsx"]).toContain("@codemirror/view");
  });

  it("imports CodeMirror only in the design system's code editor", () => {
    expect(files.filter(importsCodeMirror)).toEqual(["components/ui/code-editor.tsx"]);
  });

  it("loads the code editor in the editor entry", () => {
    expect(reachable(ENTRIES.editor).has("components/ui/code-editor.tsx")).toBe(true);
  });

  it.each(["chat", "landing", "templates"])("keeps CodeMirror out of the %s entry", (page) => {
    const loaded = [...reachable(ENTRIES[page])];

    expect(loaded.length).toBeGreaterThan(1);
    expect(loaded.filter(importsCodeMirror)).toEqual([]);
  });
});
