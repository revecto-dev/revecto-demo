import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { getDocument } from "pdfjs-dist";
import { openPdf } from "./pdf-document.js";

vi.mock("pdfjs-dist", () => ({ getDocument: vi.fn() }));
vi.mock("./pdf-worker.js", () => ({}));

const SRC = fileURLToPath(new URL(".", import.meta.url));

describe("openPdf", () => {
  it("opens the bytes with WebAssembly off and gives the loading task", () => {
    const task = { promise: Promise.resolve() };
    getDocument.mockReturnValue(task);
    const bytes = new Uint8Array([37, 80, 68, 70]);

    expect(openPdf(bytes)).toBe(task);
    expect(getDocument).toHaveBeenCalledTimes(1);
    expect(getDocument).toHaveBeenCalledWith({ data: bytes, useWasm: false });
  });

  it("is the only caller of getDocument in src/", () => {
    const callers = readdirSync(SRC, { recursive: true })
      .filter((file) => /\.jsx?$/.test(file) && !/\.test\.jsx?$/.test(file))
      .filter((file) => readFileSync(`${SRC}${file}`, "utf8").includes("getDocument"));

    expect(callers).toEqual(["pdf-document.js"]);
  });
});
