import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const RULES = readFileSync(new URL("../public/_redirects", import.meta.url), "utf8")
  .split("\n")
  .filter((line) => line.trim() && !line.startsWith("#"))
  .map((line) => line.trim().split(/\s+/));

describe("_redirects", () => {
  it("sends /playground and /playground/ to /editor/ permanently", () => {
    expect(RULES).toEqual([
      ["/playground", "/editor/", "301"],
      ["/playground/", "/editor/", "301"],
    ]);
  });

  it("leaves the editor's API path to the Worker", () => {
    expect(RULES.some(([from]) => from.includes("*") || from.startsWith("/playground/api"))).toBe(false);
  });
});
