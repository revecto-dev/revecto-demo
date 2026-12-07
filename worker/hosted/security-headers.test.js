import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SECURITY_HEADERS, withSecurityHeaders } from "./security-headers.js";

const expectSecured = (response) => {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(response.headers.get(name)).toBe(value);
};

describe("withSecurityHeaders", () => {
  it("adds the three headers to a JSON response and keeps its status and body", async () => {
    const response = withSecurityHeaders(Response.json({ ok: true }, { status: 201 }));

    expectSecured(response);
    expect(response.status).toBe(201);
    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(await response.json()).toEqual({ ok: true });
  });

  it("adds the three headers to a streamed response and streams its body", async () => {
    const encoder = new TextEncoder();
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode("data: one\n\n"));
        controller.enqueue(encoder.encode("data: two\n\n"));
        controller.close();
      },
    });

    const response = withSecurityHeaders(new Response(body, { headers: { "Content-Type": "text/event-stream" } }));

    expectSecured(response);
    expect(response.headers.get("Content-Type")).toBe("text/event-stream");
    expect(await response.text()).toBe("data: one\n\ndata: two\n\n");
  });

  it("keeps a header the response already sets", () => {
    const response = withSecurityHeaders(new Response("x", { headers: { "X-Frame-Options": "SAMEORIGIN" } }));

    expect(response.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(response.headers.get("Referrer-Policy")).toBe(SECURITY_HEADERS["Referrer-Policy"]);
  });
});

describe("public/_headers", () => {
  it("holds one rule, /*, with the same headers and values as the constant", () => {
    const lines = readFileSync(new URL("../../public/_headers", import.meta.url), "utf8")
      .split("\n")
      .filter((line) => line.trim() !== "");
    const [path, ...headerLines] = lines;
    const headers = Object.fromEntries(
      headerLines.map((line) => {
        const at = line.indexOf(":");
        return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
      }),
    );

    expect(path).toBe("/*");
    expect(headers).toEqual(SECURITY_HEADERS);
  });
});
