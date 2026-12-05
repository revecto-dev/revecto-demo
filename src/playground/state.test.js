import { describe, expect, it } from "vitest";
import { EXAMPLES } from "./examples.js";
import { chooseExample, editHtml, optionsText, switchEngine } from "./state.js";

const example = (name) => EXAMPLES.find((e) => e.name === name);

describe("examples", () => {
  it("lists the six examples, receipt first, with their labels and engines", () => {
    expect(EXAMPLES.map(({ name, label, engine }) => [name, label, engine])).toEqual([
      ["receipt", "Receipt (Forme)", "forme"],
      ["report", "Multi-page report (Forme)", "forme"],
      ["certificate", "Certificate (Chromium)", "chromium"],
      ["chart", "SVG chart (Chromium)", "chromium"],
      ["letter", "Letter (Chromium)", "chromium"],
      ["multilingual", "Multilingual (Chromium)", "chromium"],
    ]);
  });

  it("loads each example's HTML", () => {
    for (const { html } of EXAMPLES) expect(html.startsWith("<!doctype html>")).toBe(true);
  });
});

describe("chooseExample", () => {
  it.each([
    ["receipt", "forme", { paper_size: "A5", tagged: false }],
    ["report", "forme", { paper_size: "A4" }],
    ["certificate", "chromium", { landscape: true }],
    ["chart", "chromium", null],
    ["letter", "chromium", { paper_size: "Letter", margin_top: "0.6in", margin_bottom: "0.6in" }],
    ["multilingual", "chromium", null],
  ])("sets %s's HTML, engine %s and options %j", (name, engine, options) => {
    expect(chooseExample(example(name))).toEqual({ html: example(name).html, engine, options });
  });
});

describe("editHtml", () => {
  it("replaces the HTML and keeps the engine and options", () => {
    const state = chooseExample(example("receipt"));

    expect(editHtml(state, "<p>x</p>")).toEqual({ html: "<p>x</p>", engine: "forme", options: state.options });
  });
});

describe("switchEngine", () => {
  it("sets the engine, keeps the HTML and clears the options", () => {
    const state = chooseExample(example("certificate"));

    expect(switchEngine(state, "forme")).toEqual({ html: state.html, engine: "forme", options: null });
  });
});

describe("optionsText", () => {
  it.each([
    [{ paper_size: "A5", tagged: false }, "Options: A5, untagged"],
    [{ paper_size: "A4" }, "Options: A4"],
    [{ landscape: true }, "Options: landscape"],
    [{ paper_size: "Letter", margin_top: "0.6in", margin_bottom: "0.6in" }, "Options: Letter, 0.6in top and bottom margins"],
  ])("shows %j as %s", (options, text) => {
    expect(optionsText(options)).toBe(text);
  });

  it("matches options by value", () => {
    expect(optionsText({ tagged: false, paper_size: "A5" })).toBe("Options: A5, untagged");
  });

  it("gives null for no options", () => {
    expect(optionsText(null)).toBeNull();
  });
});
