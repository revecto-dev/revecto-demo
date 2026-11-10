import { afterEach, describe, expect, it, vi } from "vitest";
import { renderPdf, toBase64 } from "./render-pdf.js";

const env = { REVECTO_API_URL: "http://revecto.test", REVECTO_API_KEY: "test-key" };
const html = "<!doctype html><html><body>hi</body></html>";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("toBase64", () => {
  it("round-trips a 100,000-byte buffer", () => {
    const bytes = new Uint8Array(100_000);
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = (i * 31 + 7) % 256;

    const decoded = Uint8Array.from(atob(toBase64(bytes)), (c) => c.charCodeAt(0));

    expect(decoded).toEqual(bytes);
  });
});

describe("renderPdf", () => {
  it("sends the HTML to Revecto with forme and returns the PDF as base64", async () => {
    const upstream = vi.fn(async () => new Response("%PDF-1.7", { status: 200 }));
    vi.stubGlobal("fetch", upstream);

    const result = await renderPdf({ html, filename: "dir/report.pdf" }, env);

    expect(upstream).toHaveBeenCalledOnce();
    const [url, init] = upstream.mock.calls[0];
    expect(url).toBe("http://revecto.test/v1/convert");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      Authorization: "Bearer test-key",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(init.body)).toEqual({ engine: "forme", html });
    expect(result).toEqual({ ok: true, filename: "report.pdf", bytes: 8, pdf_base64: btoa("%PDF-1.7") });
  });

  const refusal = (unsupported) =>
    new Response(JSON.stringify({ code: "unsupported_document", error: "not supported", unsupported }), { status: 422 });

  it("lists a refusal's unsupported entries", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => refusal(["unsupported property: box-shadow", "overflow-x: hidden"])));

    expect(await renderPdf({ html, filename: "a.pdf" }, env)).toEqual({
      ok: false,
      kind: "refused",
      unsupported: ["unsupported property: box-shadow", "overflow-x: hidden"],
      error: "Refused by the renderer. Unsupported: unsupported property: box-shadow; overflow-x: hidden",
    });
  });

  it("truncates a refusal to 2,000 characters", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => refusal(["x".repeat(5000)])));

    const { error } = await renderPdf({ html, filename: "a.pdf" }, env);

    expect(error).toHaveLength(2000);
  });

  it.each([
    ["another 422 code", 422, '{"code":"engine_limit_exceeded","error":"secret detail"}'],
    ["a 422 that is not JSON", 422, "secret detail"],
    ["a 429", 429, '{"error":"secret detail"}'],
    ["a 500", 500, "secret detail"],
  ])("hides the body of %s", async (_, status, body) => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));

    expect(await renderPdf({ html, filename: "a.pdf" }, env)).toEqual({
      ok: false,
      kind: "other",
      error: `Rendering failed (${status})`,
    });
  });

  it("returns a thrown fetch as kind other with its message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("connection refused");
    }));

    expect(await renderPdf({ html, filename: "a.pdf" }, env)).toEqual({
      ok: false,
      kind: "other",
      error: "connection refused",
    });
  });

  it.each([
    ["a missing input", undefined, "invalid tool input"],
    ["an empty html", { html: "", filename: "a.pdf" }, "invalid tool input"],
    ["a non-string filename", { html, filename: 1 }, "invalid tool input"],
    ["a filename without .pdf", { html, filename: "a.html" }, "filename must be a plain name ending in .pdf"],
    ["a bare .pdf", { html, filename: "x/.pdf" }, "filename must be a plain name ending in .pdf"],
  ])("rejects %s without calling Revecto", async (_, input, error) => {
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);

    expect(await renderPdf(input, env)).toEqual({ ok: false, kind: "invalid", error });
    expect(upstream).not.toHaveBeenCalled();
  });
});
