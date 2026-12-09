import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { savePdf, viewerSrc } from "./pdf-file.js";

const OBJECT_URL = "blob:http://localhost/1234";

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(URL, "createObjectURL").mockReturnValue(OBJECT_URL);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("viewerSrc", () => {
  it("ends the object URL with #navpanes=0", () => {
    expect(viewerSrc(OBJECT_URL)).toBe(`${OBJECT_URL}#navpanes=0`);
  });
});

describe("savePdf", () => {
  it("links the fragment-free object URL and revokes it later", () => {
    const link = { click: vi.fn() };
    vi.stubGlobal("document", { createElement: vi.fn(() => link) });

    savePdf("a.pdf", new TextEncoder().encode("%PDF-1.7"));

    expect(link.href).toBe(OBJECT_URL);
    expect(link.download).toBe("a.pdf");
    expect(link.click).toHaveBeenCalledOnce();
    const blob = URL.createObjectURL.mock.calls[0][0];
    expect(blob.type).toBe("application/pdf");
    vi.runAllTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(OBJECT_URL);
  });
});
