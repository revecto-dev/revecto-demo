// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { DemoHeader } from "./demo-header.jsx";
import { SOURCES } from "./links.js";

afterEach(cleanup);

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
});
