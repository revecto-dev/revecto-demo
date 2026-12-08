// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { DemoHeader } from "./demo-header.jsx";
import { SOURCES } from "./links.js";

let wide = true;

beforeEach(() => {
  wide = true;
  vi.stubGlobal("matchMedia", (query) => ({ matches: wide, media: query, addEventListener() {}, removeEventListener() {} }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const href = (name) => screen.getByRole("link", { name }).getAttribute("href");

describe("DemoHeader", () => {
  it("links the logo to the demo home, never to revecto.dev", () => {
    render(<DemoHeader page="Template editor" sources={SOURCES.editor} />);

    expect(href("Revecto demos")).toBe("/");
    expect(screen.getAllByRole("link").some((link) => link.getAttribute("href") === "https://www.revecto.dev")).toBe(false);
  });

  it("names the page and offers All demos and an API key", () => {
    render(<DemoHeader page="Template editor" sources={SOURCES.editor} />);

    expect(screen.getByRole("heading", { name: "Template editor" })).toBeTruthy();
    expect(href("All demos")).toBe("/");
    expect(href("Get an API key")).toBe("https://app.revecto.dev");
  });

  it.each([
    ["chat", ["page", "Worker", "API call"]],
    ["templates", ["page", "Worker", "templates"]],
    ["editor", ["page", "Worker"]],
  ])("links the %s page to each of its sources", (demo, labels) => {
    render(<DemoHeader page="Demo" sources={SOURCES[demo]} />);

    for (const [index, label] of labels.entries()) {
      expect(href(`${label} source on GitHub`)).toBe(SOURCES[demo][index].href);
    }
  });

  it("gives the landing Docs and the repository instead of All demos", () => {
    render(<DemoHeader />);

    expect(href("Revecto demos")).toBe("/");
    expect(href("Docs")).toBe("https://docs.revecto.dev");
    expect(href("Source")).toBe("https://github.com/revecto-dev/revecto-demo");
    expect(screen.queryByRole("link", { name: "All demos" })).toBeNull();
  });

  it.each([
    [true, ["Revecto demos", "page source on GitHub", "Worker source on GitHub", "All demos", "Get an API key"]],
    [false, ["Revecto demos", "All demos", "Get an API key", "page source on GitHub", "Worker source on GitHub"]],
  ])("orders the links as they read at lg=%s", (isWide, names) => {
    wide = isWide;
    render(<DemoHeader page="Template editor" sources={SOURCES.editor} />);

    expect(screen.getAllByRole("link").map((link) => link.getAttribute("aria-label") ?? link.textContent)).toEqual(names);
  });
});
