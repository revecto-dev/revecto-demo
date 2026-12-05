import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "./index.js";

const env = { REVECTO_API_URL: "http://revecto.test", REVECTO_API_KEY: "test-key" };

const call = (path, init, overrides = {}) =>
  worker.fetch(new Request(`http://localhost${path}`, init), { ...env, ...overrides });

const postChat = (body, overrides) =>
  call("/openui-chat/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body }, overrides);

describe("/openui-chat/api/chat routing", () => {
  it.each([
    ["a non-JSON body", "not json"],
    ["a missing messages array", JSON.stringify({ threadId: "t" })],
    ["a non-array messages", JSON.stringify({ messages: "hi" })],
    ["a JSON null", "null"],
  ])("rejects %s with 400", async (_, body) => {
    const response = await postChat(body, { ANTHROPIC_API_KEY: "claude-key" });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid request" });
  });

  it("checks the body before the key", async () => {
    const response = await postChat("not json");

    expect(response.status).toBe(400);
  });

  it("answers a missing ANTHROPIC_API_KEY with a single RUN_ERROR event", async () => {
    const response = await postChat(
      JSON.stringify({ threadId: "t", runId: "r", messages: [{ id: "1", role: "user", content: "hi" }] }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/event-stream");
    expect(await response.text()).toBe(
      `data: ${JSON.stringify({ type: "RUN_ERROR", message: "ANTHROPIC_API_KEY is not set" })}\n\n`,
    );
  });

  it("answers a missing Workers AI key the same way when that model is selected", async () => {
    const response = await postChat(JSON.stringify({ messages: [] }), {
      ANTHROPIC_API_KEY: "claude-key",
      MODEL: "workers-ai:@cf/x/y",
    });

    expect(await response.text()).toContain("CLOUDFLARE_ACCOUNT_ID is not set");
  });

  it("answers an unknown model prefix with a single RUN_ERROR event", async () => {
    const response = await postChat(JSON.stringify({ messages: [] }), { MODEL: "openai:gpt" });

    expect(await response.text()).toContain("unknown model: openai:gpt");
  });

  it("returns 405 for another method", async () => {
    const response = await call("/openui-chat/api/chat", { method: "GET" });

    expect(response.status).toBe(405);
    expect(await response.json()).toEqual({ error: "method not allowed" });
  });

  it.each([["/api/chat"], ["/api/pdf"], ["/openui-chat/api/other"], ["/templates/api/other"], ["/playground/api/other"]])("returns 404 for %s", async (path) => {
    const response = await call(path, { method: "POST" });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not found" });
  });

  it("serves no /api/config", async () => {
    const response = await call("/api/config", { method: "GET" });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not found" });
  });
});

describe("/templates/api/render routing", () => {
  const postTemplates = (body, overrides) =>
    call("/templates/api/render", { method: "POST", body: JSON.stringify(body) }, overrides);
  const certificate = {
    template: "certificate",
    fields: { recipient: "Jane Doe", title: "Advanced PDF Automation", date: "December 5, 2026", issuer: "Revecto Academy" },
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([[undefined], [""]])("answers a %j TEMPLATE_INVOICE_ID with its name", async (id) => {
    const response = await postTemplates({ template: "invoice", fields: {} }, { TEMPLATE_INVOICE_ID: id });

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "TEMPLATE_INVOICE_ID is not set" });
  });

  it("checks REVECTO_API_KEY before the body", async () => {
    const response = await call("/templates/api/render", { method: "POST", body: "not json" }, { REVECTO_API_KEY: "" });

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "REVECTO_API_KEY is not set" });
  });

  it("renders without a guard and logs nothing for a missing setting", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
    const upstream = vi.fn(async () => new Response("%PDF-1.7", { status: 200 }));
    vi.stubGlobal("fetch", upstream);

    const response = await postTemplates(certificate, { TEMPLATE_CERTIFICATE_ID: "certificate-id" });
    await postTemplates({ template: "invoice", fields: {} });

    expect(response.status).toBe(200);
    expect(upstream.mock.calls[0][0]).toBe("http://revecto.test/v1/render");
    expect(error).not.toHaveBeenCalled();
  });

  it("returns 405 for another method", async () => {
    const response = await call("/templates/api/render", { method: "GET" });

    expect(response.status).toBe(405);
    expect(await response.json()).toEqual({ error: "method not allowed" });
  });
});

describe("/playground/api/render routing", () => {
  const postPlayground = (body, overrides) =>
    call("/playground/api/render", { method: "POST", body: JSON.stringify(body) }, overrides);

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([[undefined], [""]])("answers a %j REVECTO_API_KEY with 503 before the body, logging nothing", async (key) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await call("/playground/api/render", { method: "POST", body: "not json" }, { REVECTO_API_KEY: key });

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "REVECTO_API_KEY is not set" });
    expect(error).not.toHaveBeenCalled();
  });

  it("converts without a guard", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const upstream = vi.fn(async () => new Response("%PDF-1.7", { status: 200 }));
    vi.stubGlobal("fetch", upstream);

    const response = await postPlayground({ html: "<p>Hello</p>", engine: "forme" });

    expect(response.status).toBe(200);
    expect((await response.json()).filename).toBe("playground.pdf");
    const [url, init] = upstream.mock.calls[0];
    expect(url).toBe("http://revecto.test/v1/convert");
    expect(init.headers.Authorization).toBe("Bearer test-key");
  });

  it("returns 405 for another method", async () => {
    const response = await call("/playground/api/render", { method: "GET" });

    expect(response.status).toBe(405);
    expect(await response.json()).toEqual({ error: "method not allowed" });
  });
});

describe("the example's import graph", () => {
  const importsOf = (file) =>
    [...readFileSync(file, "utf8").matchAll(/^(?:import|export)\b[^;]*?from\s+"([^"]+)"/gm)].map((m) => m[1]);

  function graph(entry, seen = new Set()) {
    if (seen.has(entry)) return seen;
    seen.add(entry);
    for (const specifier of importsOf(entry)) {
      if (specifier.startsWith(".")) graph(resolve(dirname(entry), specifier), seen);
      else seen.add(specifier);
    }
    return seen;
  }

  it("holds no @sentry module and nothing of worker/hosted", () => {
    const modules = [...graph(fileURLToPath(new URL("./index.js", import.meta.url)))];

    expect(modules).toContain("@anthropic-ai/sdk");
    expect(modules.filter((m) => m.includes("@sentry") || m.includes("/hosted/"))).toEqual([]);
  });
});
