import { describe, expect, it } from "vitest";
import { STARTERS } from "./starters.js";
import { choosePageSize, chooseStarter, editData, editHtml, isRenderKey, optionsText, pageSizeOf, parseData, switchEngine } from "./state.js";

const starter = (id) => STARTERS.find((s) => s.id === id);

describe("chooseStarter", () => {
  it("takes the starter's name, HTML, data as indented JSON, engine and options", () => {
    expect(chooseStarter(starter("template:certificate"))).toEqual({
      starter: "template:certificate",
      name: "certificate",
      html: starter("template:certificate").html,
      data: JSON.stringify(starter("template:certificate").data, null, 2),
      engine: "chromium",
      options: { landscape: true },
    });
  });
});

describe("edits", () => {
  const state = chooseStarter(starter("template:receipt"));

  it("keeps the starter's name for the downloaded PDF", () => {
    expect(editData(state, "{}").name).toBe("receipt");
  });

  it("keeps the engine and options and clears the starter when the HTML or data changes", () => {
    expect(editHtml(state, "<p/>")).toEqual({ ...state, starter: null, html: "<p/>" });
    expect(editData(state, "{}")).toEqual({ ...state, starter: null, data: "{}" });
  });

  it("clears the options when the engine changes, and keeps the state for the same engine", () => {
    expect(switchEngine(state, "chromium")).toEqual({ ...state, starter: null, engine: "chromium", options: null });
    expect(switchEngine(state, "forme")).toBe(state);
  });

  it("prints on the chosen paper size only", () => {
    expect(choosePageSize(state, "Letter")).toEqual({ ...state, starter: null, options: { paper_size: "Letter" } });
    const a4 = choosePageSize(state, "A4");
    expect(choosePageSize(a4, "A4")).toBe(a4);
  });
});

describe("pageSizeOf", () => {
  it("reads paper_size, or A4 by default", () => {
    expect(pageSizeOf({ paper_size: "A5" })).toBe("A5");
    expect(pageSizeOf({ landscape: true })).toBe("A4");
    expect(pageSizeOf(null)).toBe("A4");
  });
});

describe("optionsText", () => {
  it.each([
    [{ paper_size: "A5", tagged: false }, "A5, untagged"],
    [{ landscape: true }, "landscape"],
    [{ paper_size: "Letter", margin_top: "0.6in", margin_bottom: "0.6in" }, "Letter, 0.6in top and bottom margins"],
    [null, null],
  ])("shows %j as %j", (options, text) => {
    expect(optionsText(options)).toBe(text);
  });
});

describe("parseData", () => {
  it("accepts an object and blank text", () => {
    expect(parseData('{"a":1}')).toEqual({ ok: true, value: { a: 1 } });
    expect(parseData("  ")).toEqual({ ok: true, value: {} });
  });

  it.each([["[]"], ["1"], ["null"]])("refuses %s as not an object", (text) => {
    expect(parseData(text)).toEqual({ ok: false, message: "Sample data must be a JSON object." });
  });

  it("gives the JSON error for invalid text", () => {
    expect(parseData("{").ok).toBe(false);
  });
});

describe("isRenderKey", () => {
  it("matches Cmd+Enter and Ctrl+Enter only", () => {
    expect(isRenderKey({ key: "Enter", metaKey: true })).toBe(true);
    expect(isRenderKey({ key: "Enter", ctrlKey: true })).toBe(true);
    expect(isRenderKey({ key: "Enter" })).toBe(false);
  });
});
