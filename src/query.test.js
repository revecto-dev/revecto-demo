// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { replaceQuery } from "./query.js";

describe("replaceQuery", () => {
  it("sets and removes parameters, keeping the others and the hash", () => {
    window.history.replaceState(null, "", "/editor/?utm_source=x&template=invoice#top");
    const length = window.history.length;

    replaceQuery({ template: null, starter: "example:chart" });

    expect(window.location.pathname).toBe("/editor/");
    expect(window.location.search).toBe("?utm_source=x&starter=example%3Achart");
    expect(window.location.hash).toBe("#top");
    expect(window.history.length).toBe(length);
  });
});
