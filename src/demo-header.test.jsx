// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { DemoHeader } from "./demo-header.jsx";
import { EXAMPLES } from "./links.js";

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
    render(<DemoHeader page="Template editor" example={EXAMPLES.editor} />);

    expect(href("Revecto demos")).toBe("/");
    expect(screen.getAllByRole("link").some((link) => link.getAttribute("href") === "https://www.revecto.dev")).toBe(false);
  });

  it("names the page and offers All demos and an API key", () => {
    render(<DemoHeader page="Template editor" example={EXAMPLES.editor} />);

    expect(screen.getByRole("heading", { name: "Template editor" })).toBeTruthy();
    expect(href("All demos")).toBe("/");
    expect(href("Get an API key")).toBe("https://app.revecto.dev");
  });

  it.each([
    ["chat", "Prompt to PDF"],
    ["templates", "Template gallery"],
    ["editor", "Template editor"],
  ])("links the %s page to its runnable example", (demo, page) => {
    render(<DemoHeader page={page} example={EXAMPLES[demo]} />);

    expect(href(`${page} example (${EXAMPLES[demo].label}) on GitHub`)).toBe(EXAMPLES[demo].href);
    expect(screen.getByText("Example:")).toBeTruthy();
  });

  it("gives the landing Docs and the examples repository instead of All demos", () => {
    render(<DemoHeader />);

    expect(href("Revecto demos")).toBe("/");
    expect(href("Docs")).toBe("https://docs.revecto.dev");
    expect(href("Examples on GitHub")).toBe("https://github.com/revecto-dev/revecto-examples");
    expect(screen.queryByRole("link", { name: "All demos" })).toBeNull();
  });

  it.each([
    [true, ["Revecto demos", "Template editor example (Vite + Hono on Workers) on GitHub", "All demos", "Get an API key"]],
    [false, ["Revecto demos", "All demos", "Get an API key", "Template editor example (Vite + Hono on Workers) on GitHub"]],
  ])("orders the links as they read at lg=%s", (isWide, names) => {
    wide = isWide;
    render(<DemoHeader page="Template editor" example={EXAMPLES.editor} />);

    expect(screen.getAllByRole("link").map((link) => link.getAttribute("aria-label") ?? link.textContent)).toEqual(names);
  });
});
