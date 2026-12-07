// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { DemoHeader } from "./demo-header.jsx";

afterEach(cleanup);

describe("DemoHeader", () => {
  it("links the logo to revecto.dev and offers an API key", () => {
    render(<DemoHeader title="HTML playground" />);

    expect(screen.getByRole("link", { name: "revecto.dev" }).getAttribute("href")).toBe("https://www.revecto.dev");
    expect(screen.getByRole("link", { name: "Get an API key" }).getAttribute("href")).toBe("https://app.revecto.dev");
    expect(screen.getByRole("link", { name: "All demos" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("heading", { name: "HTML playground" })).toBeTruthy();
  });
});
