import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createVerifier } from "./turnstile.js";

const FAILED = "Verification failed. Reload and try again.";

function stubBrowser({ scriptFails = false } = {}) {
  const widget = {
    render: vi.fn((_, options) => {
      widget.options = options;
      return "widget-id";
    }),
    execute: vi.fn(),
    reset: vi.fn(),
  };
  const head = {
    append: (script) => {
      head.script = script;
      queueMicrotask(() => (scriptFails ? script.onerror() : script.onload()));
    },
  };
  vi.stubGlobal("document", { createElement: () => ({}), head });
  vi.stubGlobal("window", { turnstile: widget });
  return { widget, head };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("createVerifier", () => {
  it("loads the explicit script and renders an execute, interaction-only widget", async () => {
    const { widget, head } = stubBrowser();

    await createVerifier("site-key", "container");

    expect(head.script.src).toBe("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit");
    expect(widget.render).toHaveBeenCalledWith("container", expect.any(Object));
    expect(widget.options).toMatchObject({ sitekey: "site-key", execution: "execute", appearance: "interaction-only" });
  });

  it("rejects when the script does not load", async () => {
    stubBrowser({ scriptFails: true });

    await expect(createVerifier("site-key", "container")).rejects.toThrow(FAILED);
  });

  it("executes per call, resolves with the token and resets the widget", async () => {
    const { widget } = stubBrowser();
    const verifier = await createVerifier("site-key", "container");

    const first = verifier.token();
    expect(widget.execute).toHaveBeenCalledWith("widget-id");
    widget.options.callback("token-1");
    await expect(first).resolves.toBe("token-1");
    expect(widget.reset).toHaveBeenCalledTimes(1);

    const second = verifier.token();
    widget.options.callback("token-2");
    await expect(second).resolves.toBe("token-2");
    expect(widget.execute).toHaveBeenCalledTimes(2);
  });

  it.each(["error-callback", "timeout-callback", "expired-callback"])("rejects on %s", async (callback) => {
    const { widget } = stubBrowser();
    const verifier = await createVerifier("site-key", "container");

    const token = verifier.token();
    widget.options[callback]();

    await expect(token).rejects.toThrow(FAILED);
    expect(widget.reset).toHaveBeenCalledOnce();
  });

  it("rejects after 60 seconds without an answer", async () => {
    const { widget } = stubBrowser();
    const verifier = await createVerifier("site-key", "container");

    const token = verifier.token();
    const settled = expect(token).rejects.toThrow(FAILED);
    await vi.advanceTimersByTimeAsync(59999);
    expect(widget.reset).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    await settled;
    expect(widget.reset).toHaveBeenCalledOnce();
  });
});
