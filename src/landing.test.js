import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const INDEX = readFileSync(new URL("../index.html", import.meta.url), "utf8");

function landingHeader() {
  const start = INDEX.indexOf('<header class="landing-header">');
  const end = INDEX.indexOf("</header>", start);
  expect(start).toBeGreaterThanOrEqual(0);
  return INDEX.slice(start, end);
}

describe("landing header", () => {
  it("links to revecto.dev and to an API key", () => {
    const header = landingHeader();

    expect(header).toContain('href="https://www.revecto.dev"');
    expect(header).toContain('href="https://app.revecto.dev"');
  });
});
