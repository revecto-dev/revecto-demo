import { describe, expect, it, vi } from "vitest";
import { DAILY_LIMIT_VARS, guard } from "./guard.js";

function setup({ siteverify = { success: true, hostname: "demo.test" }, limit = true, budget = true } = {}) {
  const fakes = {
    fetch: vi.fn(async () => Response.json(siteverify)),
    limit: vi.fn(async () => ({ success: limit })),
    reserve: vi.fn(async () => ({ ok: budget })),
    idFromName: vi.fn((name) => `id:${name}`),
  };
  fakes.get = vi.fn(() => ({ reserve: fakes.reserve }));
  fakes.env = {
    TURNSTILE_SECRET: "turnstile-secret",
    TURNSTILE_HOSTNAME: "demo.test",
    RATE_LIMITER: { limit: fakes.limit },
    BUDGET: { idFromName: fakes.idFromName, get: fakes.get },
  };
  return fakes;
}

const request = (headers = { "x-turnstile-token": "token", "CF-Connecting-IP": "203.0.113.9" }) =>
  new Request("http://demo.test/openui-chat/api/chat", { method: "POST", headers });

const run = (fakes, req = request()) => guard(req, fakes.env, "openui-chat", 7, { fetch: fakes.fetch });

const expectRefused = async (result) => {
  expect(Object.keys(result)).toEqual(["response"]);
  expect(result.response.status).toBe(403);
  expect(await result.response.json()).toEqual({ error: "Verification failed. Reload and try again." });
};

describe("guard", () => {
  it("names each demo's daily limit variable", () => {
    expect(DAILY_LIMIT_VARS).toEqual({
      "openui-chat": "DAILY_LIMIT_CHAT",
      templates: "DAILY_LIMIT_TEMPLATES",
      playground: "DAILY_LIMIT_PLAYGROUND",
    });
  });

  it("refuses a missing token without calling Siteverify", async () => {
    const fakes = setup();

    await expectRefused(await run(fakes, request({ "CF-Connecting-IP": "203.0.113.9" })));
    expect(fakes.fetch).not.toHaveBeenCalled();
    expect(fakes.limit).not.toHaveBeenCalled();
    expect(fakes.reserve).not.toHaveBeenCalled();
  });

  it.each([
    ["a failed check", { success: false, hostname: "demo.test" }],
    ["a hostname mismatch", { success: true, hostname: "other.test" }],
  ])("refuses %s before the rate limit", async (_, siteverify) => {
    const fakes = setup({ siteverify });

    await expectRefused(await run(fakes));
    expect(fakes.limit).not.toHaveBeenCalled();
    expect(fakes.reserve).not.toHaveBeenCalled();
  });

  it("sends the token, secret and client address to Siteverify", async () => {
    const fakes = setup();

    await run(fakes);

    const [url, init] = fakes.fetch.mock.calls[0];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect(Object.fromEntries(init.body)).toEqual({ secret: "turnstile-secret", response: "token", remoteip: "203.0.113.9" });
  });

  it("stops on the rate limit, keyed by address and demo", async () => {
    const fakes = setup({ limit: false });

    expect(await run(fakes)).toEqual({ limited: "rate" });
    expect(fakes.limit).toHaveBeenCalledWith({ key: "203.0.113.9:openui-chat" });
    expect(fakes.reserve).not.toHaveBeenCalled();
  });

  it("keys an unknown address as unknown", async () => {
    const fakes = setup({ limit: false });

    await run(fakes, request({ "x-turnstile-token": "token" }));

    expect(fakes.limit).toHaveBeenCalledWith({ key: "unknown:openui-chat" });
  });

  it("stops on an exhausted budget", async () => {
    const fakes = setup({ budget: false });

    expect(await run(fakes)).toEqual({ limited: "daily" });
  });

  it("reserves on the demo's own budget with the limit passed in", async () => {
    const fakes = setup();

    await run(fakes);

    expect(fakes.idFromName).toHaveBeenCalledWith("openui-chat");
    expect(fakes.get).toHaveBeenCalledWith("id:openui-chat");
    expect(fakes.reserve).toHaveBeenCalledWith(7);
  });

  it("uses the budget from deps when given", async () => {
    const fakes = setup();
    const getBudget = vi.fn(() => ({ reserve: fakes.reserve }));

    await guard(request(), fakes.env, "openui-chat", 7, { fetch: fakes.fetch, getBudget });

    expect(getBudget).toHaveBeenCalledWith(fakes.env, "openui-chat");
    expect(fakes.get).not.toHaveBeenCalled();
  });

  it("passes a request that clears every check", async () => {
    expect(await run(setup())).toEqual({ ok: true });
  });
});
