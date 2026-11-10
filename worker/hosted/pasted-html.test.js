import { describe, expect, it } from "vitest";
import { isPastedHtml } from "./pasted-html.js";

describe("isPastedHtml", () => {
  it.each([
    ["a doctype", "<!DOCTYPE html><p>x"],
    ["an html tag", "please render <html lang=en>"],
    ["a paired element", "<ul><li>a</li></ul>"],
    ["a paired element across lines", "<div>\n<p>x</p>\n</div>"],
  ])("is true for %s", (_, message) => {
    expect(isPastedHtml(message)).toBe(true);
  });

  it.each([
    ["a lone void element", "<img src=x>"],
    ["a tag named in backticks", "use a `<table>` for line items"],
    ["a tag named in text", "use <h1> for titles"],
    ["plain text", "make me an invoice"],
  ])("is false for %s", (_, message) => {
    expect(isPastedHtml(message)).toBe(false);
  });
});
