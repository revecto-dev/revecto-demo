import { describe, expect, it, vi } from "vitest";
import { createProviderFromEnv, requiredKeys } from "./index.js";

describe("requiredKeys", () => {
  it.each([
    [undefined, ["ANTHROPIC_API_KEY"]],
    ["", ["ANTHROPIC_API_KEY"]],
    ["anthropic:claude-sonnet-5", ["ANTHROPIC_API_KEY"]],
    ["workers-ai:@cf/zai-org/glm-4.7-flash", ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_AI_TOKEN"]],
  ])("for %s", (model, keys) => {
    expect(requiredKeys(model)).toEqual(keys);
  });

  it.each(["openai:gpt", "claude-haiku-5-5", "anthropic:", "toString:x"])("throws on %s", (model) => {
    expect(() => requiredKeys(model)).toThrow("unknown model");
  });
});

describe("createProviderFromEnv", () => {
  it("defaults to Haiku on Anthropic", () => {
    expect(createProviderFromEnv({}, { client: {} }).model).toBe("claude-haiku-5-5");
  });

  it("picks Anthropic by prefix and passes the client", async () => {
    const create = vi.fn(async () => ({ content: [{ type: "text", text: "yes" }] }));

    const provider = createProviderFromEnv({ MODEL: "anthropic:claude-x" }, { client: { messages: { create } } });
    await provider.complete({ system: "s", prompt: "p" });

    expect(create.mock.calls[0][0].model).toBe("claude-x");
  });

  it("picks Workers AI by prefix and passes fetch", async () => {
    const fetch = vi.fn(async () => Response.json({ choices: [{ message: { content: "yes" } }] }));

    const provider = createProviderFromEnv({ MODEL: "workers-ai:@cf/x/y" }, { fetch });
    await provider.complete({ system: "s", prompt: "p" });

    expect(JSON.parse(fetch.mock.calls[0][1].body).model).toBe("@cf/x/y");
  });

  it("throws on an unknown prefix", () => {
    expect(() => createProviderFromEnv({ MODEL: "openai:gpt" })).toThrow("unknown model: openai:gpt");
  });
});
