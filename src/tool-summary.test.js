import { describe, expect, it } from "vitest";
import { summary, toolError } from "./tool-summary.js";

describe("summary", () => {
  it("replaces a PDF result with its file name and size", () => {
    const content = JSON.stringify({ filename: "a.pdf", bytes: 12, pdf_base64: "JVBERi0=" });
    expect(summary(content)).toBe("Saved a.pdf (12 bytes)");
  });

  it("replaces an error result with its text", () => {
    expect(summary(JSON.stringify({ error: "422: bad" }))).toBe("422: bad");
  });

  it.each([["plain text"], ['{"other":1}'], ["null"], ["3"]])("keeps %s unchanged", (content) => {
    expect(summary(content)).toBe(content);
  });
});

describe("toolError", () => {
  it("returns the text of an error result", () => {
    expect(toolError(JSON.stringify({ error: "422: bad" }))).toBe("422: bad");
  });

  it.each([['{"filename":"a.pdf","bytes":1,"pdf_base64":"QQ=="}'], ["plain text"], ['{"error":1}'], ["null"]])(
    "returns undefined for %s",
    (content) => {
      expect(toolError(content)).toBeUndefined();
    },
  );
});
