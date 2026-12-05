import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fixedLine, handleChat } from "./chat.js";
import { DAILY_LIMIT_LINE, NOT_A_PDF_LINE, SUMMARY_FALLBACK_LINE } from "./config.js";
import { SUMMARY, fakeProvider, readEvents, textTurn, toolTurn } from "./test-support.js";

const env = { REVECTO_API_URL: "http://revecto.test", REVECTO_API_KEY: "test-key" };
const html = "<!doctype html><html><body>hi</body></html>";
const input = { html, filename: "report.pdf" };
const userHi = [{ id: "1", role: "user", content: "hi" }];
const PUBLIC_ERROR = "Something went wrong. Try again.";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const chat = async (turns, options = {}) => {
  const provider = fakeProvider(turns);
  const response = handleChat({ threadId: "t", runId: "r", messages: userHi }, env, {
    createProvider: () => provider,
    ...options,
  });
  return { provider, response, events: await readEvents(response) };
};

const onlyPdf = (turns, options = {}) =>
  chat(turns, { onlyPdf: true, maxCalls: 3, publicErrors: true, retryOnRefusal: true, ...options });

const stubRevecto = (...responses) => {
  const upstream = vi.fn(async () => {
    const next = responses.length > 1 ? responses.shift() : responses[0];
    return next();
  });
  vi.stubGlobal("fetch", upstream);
  return upstream;
};
const pdf = () => new Response("%PDF-1.7", { status: 200 });
const refusal = () =>
  new Response(JSON.stringify({ code: "unsupported_document", error: "no", unsupported: ["box-shadow"] }), {
    status: 422,
  });

const choices = (provider) => provider.requests.map((r) => r.toolChoice);
const texts = (events) => events.filter((e) => e.type === "TEXT_MESSAGE_CONTENT").map((e) => e.delta);
const results = (events) =>
  events.filter((e) => e.type === "TOOL_CALL_RESULT").map((e) => [e.toolCallId, JSON.parse(e.content)]);
const RETRYING = { retrying: true };
const RENDER_FAILED = { error: "Rendering failed. Try again in a moment." };
const REFUSED_TWICE = { error: "This document couldn't be rendered. Try again." };
const TOO_LONG = { error: "Document too long. Try a shorter one." };
const noTextFinish = (stopReason, detail) => ({
  type: "finish",
  stopReason,
  detail,
  assistantTurn: { role: "assistant", content: [] },
  toolCalls: [],
  usage: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 },
});
const failing = (error) => ({
  ...fakeProvider(),
  async *stream() {
    throw error;
  },
});

describe("handleChat", () => {
  it("streams a text-only answer as TEXT_MESSAGE_START, CONTENT and END", async () => {
    const { response, events } = await chat([textTurn("Hello")]);

    expect(response.headers.get("Content-Type")).toBe("text/event-stream");
    expect(response.headers.get("Cache-Control")).toBe("no-cache");
    const messageId = events[0].messageId;
    expect(typeof messageId).toBe("string");
    expect(events).toEqual([
      { type: "TEXT_MESSAGE_START", messageId },
      { type: "TEXT_MESSAGE_CONTENT", messageId, delta: "Hello" },
      { type: "TEXT_MESSAGE_END", messageId },
    ]);
  });

  it("sends the system prompt with its forme rules, the neutral tool, the history and the limits", async () => {
    const { provider } = await chat([textTurn()]);

    const [request] = provider.requests;
    expect(request.system).toContain("You have one tool, render_pdf.");
    expect(request.system).toContain("render_pdf uses a strict CSS subset.");
    expect(request.system).toContain("If a call is refused, fix exactly what the error lists");
    expect(request.system).toContain("Keep images the user gave; add no other external resources than Google Fonts.");
    expect(request.system).toContain("max-height, background images, :link,");
    expect(request.system).not.toContain("no external resources other than Google Fonts");
    expect(request.tool.name).toBe("render_pdf");
    expect(request.tool.schema.required).toEqual(["html", "filename"]);
    expect(request.toolChoice).toBe("auto");
    expect(request.maxTokens).toBe(64000);
    expect(request.messages).toEqual([{ role: "user", content: "hi" }]);
  });

  it("runs render_pdf, streams the result and calls the model again", async () => {
    const upstream = stubRevecto(pdf);
    const first = toolTurn([["tu1", input]]);

    const { events, provider } = await chat([first, textTurn()]);

    expect(events.map((e) => e.type)).toEqual([
      "TOOL_CALL_START",
      "TOOL_CALL_ARGS",
      "TOOL_CALL_END",
      "TOOL_CALL_RESULT",
      "TEXT_MESSAGE_START",
      "TEXT_MESSAGE_CONTENT",
      "TEXT_MESSAGE_END",
    ]);
    expect(events[0]).toEqual({ type: "TOOL_CALL_START", toolCallId: "tu1", toolCallName: "render_pdf" });
    expect(events[1].delta).toBe(JSON.stringify(input));
    expect(events[2]).toEqual({ type: "TOOL_CALL_END", toolCallId: "tu1" });
    expect(events[3]).toEqual({
      type: "TOOL_CALL_RESULT",
      messageId: expect.any(String),
      toolCallId: "tu1",
      content: JSON.stringify({
        filename: "report.pdf",
        bytes: 8,
        pdf_base64: btoa("%PDF-1.7"),
        tool_call_id: "tu1",
      }),
      role: "tool",
    });

    expect(upstream).toHaveBeenCalledOnce();
    expect(JSON.parse(upstream.mock.calls[0][1].body)).toEqual({ engine: "forme", html });

    expect(choices(provider)).toEqual(["auto", "auto"]);
    expect(provider.requests[1].messages).toEqual([
      { role: "user", content: "hi" },
      first.at(-1).assistantTurn,
      { role: "tool-results", results: [{ id: "tu1", content: "Saved report.pdf (8 bytes)", isError: false }] },
    ]);
  });

  it("gives the browser and the model the same refusal text", async () => {
    stubRevecto(refusal);

    const { events, provider } = await chat([toolTurn([["tu1", input]]), textTurn()]);

    const error = "Refused by the renderer. Unsupported: box-shadow";
    expect(events.find((e) => e.type === "TOOL_CALL_RESULT").content).toBe(JSON.stringify({ error }));
    expect(provider.requests[1].messages.at(-1)).toEqual({
      role: "tool-results",
      results: [{ id: "tu1", content: error, isError: true }],
    });
  });

  it("continues the loop after a refusal, with auto and no retrying result", async () => {
    stubRevecto(refusal, pdf);

    const { events, provider } = await chat([toolTurn([["tu1", input]]), toolTurn([["tu2", input]]), textTurn()]);

    expect(choices(provider)).toEqual(["auto", "auto", "auto"]);
    expect(results(events)[0]).toEqual(["tu1", { error: "Refused by the renderer. Unsupported: box-shadow" }]);
    expect(results(events)[1][1].filename).toBe("report.pdf");
  });

  it.each([
    ["a bad filename", { html, filename: "report.html" }, "filename must be a plain name ending in .pdf"],
    ["unparsable arguments", '{"html":"<p>unterminated', "invalid tool input"],
    ["arguments with trailing JSON", `{"html":"x","filename":"a.pdf"}}`, "invalid tool input"],
    ["an empty html", { html: "", filename: "a.pdf" }, "invalid tool input"],
  ])("rejects %s without a Revecto request", async (_, args, error) => {
    const upstream = stubRevecto(pdf);

    const { events, provider } = await chat([toolTurn([["tu1", args]]), textTurn()]);

    expect(upstream).not.toHaveBeenCalled();
    expect(events.find((e) => e.type === "TOOL_CALL_RESULT").content).toBe(JSON.stringify({ error }));
    expect(provider.requests[1].messages.at(-1).results).toEqual([{ id: "tu1", content: error, isError: true }]);
  });

  it("runs every tool call of a turn without onlyPdf", async () => {
    const upstream = stubRevecto(pdf);

    await chat([toolTurn([["a", input], ["b", input]]), textTurn()]);

    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it("ends with RUN_ERROR on another stop and runs no tool", async () => {
    const upstream = stubRevecto(pdf);
    const cut = toolTurn([["tu1", '{"html":']], { stopReason: "other", detail: "max_tokens" });

    const { events, provider } = await chat([cut]);

    expect(upstream).not.toHaveBeenCalled();
    expect(provider.requests).toHaveLength(1);
    expect(events.map((e) => e.type)).not.toContain("TOOL_CALL_RESULT");
    expect(events.at(-1)).toEqual({ type: "RUN_ERROR", message: "stopped: max_tokens" });
  });

  it("runs the fifth call's tools, then ends with RUN_ERROR and no sixth call", async () => {
    const upstream = stubRevecto(pdf);
    const turns = [1, 2, 3, 4, 5].map((n) => toolTurn([[`tu${n}`, { html, filename: `${n}.pdf` }]]));

    const { events, provider } = await chat(turns);

    expect(provider.requests).toHaveLength(5);
    expect(upstream).toHaveBeenCalledTimes(5);
    expect(events.at(-1)).toEqual({ type: "RUN_ERROR", message: "too many tool calls" });
    expect(events.at(-2).type).toBe("TOOL_CALL_RESULT");
  });

  it("turns a thrown provider error into RUN_ERROR and closes the stream", async () => {
    const provider = {
      ...fakeProvider(),
      async *stream() {
        throw new Error("overloaded");
      },
    };

    const response = handleChat({ messages: userHi }, env, { createProvider: () => provider });

    expect(await readEvents(response)).toEqual([{ type: "RUN_ERROR", message: "overloaded" }]);
  });

  it("reports the usage of each call with the model and the stop reason", async () => {
    stubRevecto(pdf);
    const onUsage = vi.fn();

    await chat([toolTurn([["tu1", input]]), textTurn()], { onUsage });

    expect(onUsage).toHaveBeenCalledTimes(2);
    const usage = { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 };
    expect(onUsage).toHaveBeenNthCalledWith(1, usage, "fake-model", "tool_use");
    expect(onUsage).toHaveBeenNthCalledWith(2, usage, "fake-model", "end_turn");
  });
});

describe("fixedLine", () => {
  it("is OpenUI Lang and escapes quotes and backslashes", () => {
    expect(fixedLine('say "hi" \\ bye')).toBe('root = Card([line])\nline = TextContent("say \\"hi\\" \\\\ bye")');
  });
});

describe("handleChat with onlyPdf", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("drops held text when a tool starts", async () => {
    stubRevecto(pdf);

    const { events } = await onlyPdf([toolTurn([["tu1", input]], { text: "Sure, one moment" }), textTurn(SUMMARY)]);

    expect(texts(events)).toEqual([SUMMARY]);
    expect(events[0].type).toBe("TOOL_CALL_START");
  });

  it("gives the fixed line as OpenUI Lang when the first call ends with no tool", async () => {
    const { events, provider } = await onlyPdf([textTurn("A poem")]);

    expect(texts(events)).toEqual([fixedLine(NOT_A_PDF_LINE)]);
    expect(events.map((e) => e.type)).toEqual(["TEXT_MESSAGE_START", "TEXT_MESSAGE_CONTENT", "TEXT_MESSAGE_END"]);
    expect(provider.requests).toHaveLength(1);
  });

  it("gives the public RUN_ERROR, not the fixed line, on another stop with no tool", async () => {
    const { events } = await onlyPdf([textTurn("Thinking", "other", "refusal")]);

    expect(events).toEqual([{ type: "RUN_ERROR", message: PUBLIC_ERROR }]);
  });

  it("goes render, summary on success: auto, none", async () => {
    const upstream = stubRevecto(pdf);

    const { provider, events } = await onlyPdf([toolTurn([["a", input]]), textTurn(SUMMARY)]);

    expect(choices(provider)).toEqual(["auto", "none"]);
    expect(upstream).toHaveBeenCalledOnce();
    expect(texts(events)).toEqual([SUMMARY]);
  });

  it("makes no further render when the summary call starts a tool, and gives the fallback line", async () => {
    const upstream = stubRevecto(pdf);

    const { provider, events } = await onlyPdf([toolTurn([["a", input]]), toolTurn([["b", input]])]);

    expect(choices(provider)).toEqual(["auto", "none"]);
    expect(upstream).toHaveBeenCalledOnce();
    expect(results(events).at(-1)).toEqual(["b", RETRYING]);
    expect(texts(events)).toEqual([fixedLine(SUMMARY_FALLBACK_LINE)]);
  });

  it.each([
    ["no text block", [noTextFinish("end", "end_turn")]],
    ["an empty text block", [{ type: "text-start" }, { type: "text-end" }, noTextFinish("end", "end_turn")]],
    [
      "a blank text block",
      [{ type: "text-start" }, { type: "text", delta: " \n" }, { type: "text-end" }, noTextFinish("end", "end_turn")],
    ],
    ["another stop and no text", [noTextFinish("other", "max_tokens")]],
  ])("gives the fallback line after a delivered PDF when the summary call has %s", async (_, summaryTurn) => {
    stubRevecto(pdf);

    const { provider, events } = await onlyPdf([toolTurn([["a", input]]), summaryTurn]);

    expect(provider.requests).toHaveLength(2);
    expect(texts(events)).toEqual([fixedLine(SUMMARY_FALLBACK_LINE)]);
    expect(events.filter((e) => e.type === "TEXT_MESSAGE_START")).toHaveLength(1);
    expect(events.at(-1).type).toBe("TEXT_MESSAGE_END");
  });

  it("gives no fallback line when the summary call has text", async () => {
    stubRevecto(pdf);

    const { events } = await onlyPdf([toolTurn([["a", input]]), textTurn(SUMMARY)]);

    expect(texts(events)).toEqual([SUMMARY]);
  });

  describe("summary start", () => {
    const deltas = (...parts) => [
      { type: "text-start" },
      ...parts.map((delta) => ({ type: "text", delta })),
      { type: "text-end" },
      { ...noTextFinish("end", "end_turn"), assistantTurn: { role: "assistant", content: parts.join("") } },
    ];
    let log;
    beforeEach(() => {
      log = vi.spyOn(console, "log").mockImplementation(() => {});
    });
    const dropped = () => log.mock.calls.filter(([name]) => name === "chat_summary_dropped");

    it("drops a summary with no `root =` and gives the fallback line with one log", async () => {
      stubRevecto(pdf);

      const { events } = await onlyPdf([toolTurn([["a", input]]), deltas("Card([t])\n", 't = TextContent("x")')]);

      expect(texts(events)).toEqual([fixedLine(SUMMARY_FALLBACK_LINE)]);
      expect(events.filter((e) => e.type === "TEXT_MESSAGE_START")).toHaveLength(1);
      expect(dropped()).toEqual([["chat_summary_dropped", { stop: "end_turn" }]]);
    });

    it("drops a summary that stops before it can match", async () => {
      stubRevecto(pdf);

      const { events } = await onlyPdf([toolTurn([["a", input]]), deltas("ro")]);

      expect(texts(events)).toEqual([fixedLine(SUMMARY_FALLBACK_LINE)]);
      expect(dropped()).toHaveLength(1);
    });

    it("streams a summary whose `root =` is split across deltas", async () => {
      stubRevecto(pdf);

      const { events } = await onlyPdf([
        toolTurn([["a", input]]),
        deltas("ro", "ot = Card([t])", '\nt = TextContent("x")'),
      ]);

      expect(texts(events)).toEqual(["root = Card([t])", '\nt = TextContent("x")']);
      expect(dropped()).toEqual([]);
    });

    it("streams a summary after leading blank deltas", async () => {
      stubRevecto(pdf);

      const { events } = await onlyPdf([toolTurn([["a", input]]), deltas(" ", "\n", "root =", " Card([t])")]);

      expect(texts(events)).toEqual([" \nroot =", " Card([t])"]);
      expect(dropped()).toEqual([]);
    });

    it("leaves the example's text ungated", async () => {
      stubRevecto(pdf);

      const { events } = await chat([toolTurn([["a", input]]), deltas("Card(")]);

      expect(texts(events)).toEqual(["Card("]);
      expect(dropped()).toEqual([]);
    });
  });

  it("keeps the PDF and reports a RUN_ERROR when the summary call fails", async () => {
    stubRevecto(pdf);

    const { events } = await onlyPdf([toolTurn([["a", input]]), textTurn("root = Card(", "other", "max_tokens")]);

    expect(results(events)).toHaveLength(1);
    expect(results(events)[0][1].filename).toBe("report.pdf");
    expect(events.at(-1)).toEqual({ type: "RUN_ERROR", message: PUBLIC_ERROR });
  });

  it("adds the prefix to the last user message only", async () => {
    const provider = fakeProvider([textTurn()]);
    const messages = [
      { id: "1", role: "user", content: "first" },
      { id: "2", role: "user", content: "second" },
      { id: "3", role: "assistant", content: "trailing" },
    ];

    await handleChat({ messages }, env, { createProvider: () => provider, onlyPdf: true, prefix: "Do this." }).text();

    expect(provider.requests[0].messages).toEqual([
      { role: "user", content: "first" },
      { role: "user", content: "Do this.\n\nsecond" },
      { role: "assistant", content: "trailing" },
    ]);
  });

  describe("with retryOnRefusal", () => {
    it("goes refusal, retry, summary: auto, auto, none, with no failure shown", async () => {
      const upstream = stubRevecto(refusal, pdf);

      const { provider, events } = await onlyPdf([toolTurn([["a", input]]), toolTurn([["b", input]]), textTurn()]);

      expect(choices(provider)).toEqual(["auto", "auto", "none"]);
      expect(upstream).toHaveBeenCalledTimes(2);
      expect(results(events)[0]).toEqual(["a", RETRYING]);
      expect(results(events)[1][1].filename).toBe("report.pdf");
      expect(results(events)).toHaveLength(2);
      expect(provider.requests[1].messages.at(-1).results).toEqual([
        { id: "a", content: "Refused by the renderer. Unsupported: box-shadow", isError: true },
      ]);
      expect(events.map((e) => e.type)).not.toContain("RUN_ERROR");
    });

    it("drops text the retry call writes before its tool", async () => {
      stubRevecto(refusal, pdf);

      const { events } = await onlyPdf([
        toolTurn([["a", input]]),
        toolTurn([["b", input]], { text: "Fixing it" }),
        textTurn(SUMMARY),
      ]);

      expect(texts(events)).toEqual([SUMMARY]);
    });

    it("ends after a second refusal with the plain line and no summary: auto, auto", async () => {
      const upstream = stubRevecto(refusal);

      const { provider, events } = await onlyPdf([toolTurn([["a", input]]), toolTurn([["b", input]])]);

      expect(choices(provider)).toEqual(["auto", "auto"]);
      expect(upstream).toHaveBeenCalledTimes(2);
      expect(results(events)).toEqual([
        ["a", RETRYING],
        ["b", RETRYING],
        ["b", REFUSED_TWICE],
      ]);
      expect(texts(events)).toEqual([]);
      expect(events.map((e) => e.type)).not.toContain("RUN_ERROR");
    });

    it("allows a retry after invalid tool input: auto, auto, none", async () => {
      const upstream = stubRevecto(pdf);

      const { provider, events } = await onlyPdf([toolTurn([["a", "{}"]]), toolTurn([["b", input]]), textTurn()]);

      expect(choices(provider)).toEqual(["auto", "auto", "none"]);
      expect(upstream).toHaveBeenCalledOnce();
      expect(results(events)[0]).toEqual(["a", RETRYING]);
    });

    it("gives the plain line when a retry fails on another status", async () => {
      stubRevecto(refusal, () => new Response("{}", { status: 500 }));

      const { events } = await onlyPdf([toolTurn([["a", input]]), toolTurn([["b", input]])]);

      expect(results(events).at(-1)).toEqual(["b", RENDER_FAILED]);
    });

    it.each([
      ["ends", textTurn("I cannot fix it")],
      ["stops another way", textTurn("Thinking", "other", "refusal")],
    ])("gives the open tool the plain line when the retry %s with no tool", async (_, retry) => {
      stubRevecto(refusal);

      const { provider, events } = await onlyPdf([toolTurn([["a", input]]), retry]);

      expect(provider.requests).toHaveLength(2);
      expect(results(events)).toEqual([
        ["a", RETRYING],
        ["a", RENDER_FAILED],
      ]);
      expect(texts(events)).toEqual([]);
      expect(events.map((e) => e.type)).not.toContain("RUN_ERROR");
    });
  });

  describe("render failure logs", () => {
    const REFUSAL_TEXT = "Refused by the renderer. Unsupported: box-shadow";
    const spies = () => ({
      log: vi.spyOn(console, "log").mockImplementation(() => {}),
      error: vi.spyOn(console, "error").mockImplementation(() => {}),
      onError: vi.fn(),
    });

    it.each([
      ["another status", () => new Response("{}", { status: 500 }), "Rendering failed (500)"],
      [
        "a thrown fetch",
        () => {
          throw new Error("connection reset");
        },
        "connection reset",
      ],
    ])("logs and reports %s", async (_, response, message) => {
      const { error, onError } = spies();
      stubRevecto(response);

      const { events } = await onlyPdf([toolTurn([["a", input]])], { onError });

      expect(results(events).at(-1)).toEqual(["a", RENDER_FAILED]);
      expect(error).toHaveBeenCalledWith("chat_error", { message });
      expect(onError).toHaveBeenCalledOnce();
      expect(onError.mock.calls[0][0].message).toBe(message);
    });

    it("logs and reports a second refusal with its features", async () => {
      const { log, error, onError } = spies();
      stubRevecto(refusal);

      await onlyPdf([toolTurn([["a", input]]), toolTurn([["b", input]])], { onError });

      expect(log.mock.calls.filter(([name]) => name === "chat_refused")).toEqual([
        ["chat_refused", { message: REFUSAL_TEXT }],
        ["chat_refused", { message: REFUSAL_TEXT }],
      ]);
      expect(error).toHaveBeenCalledWith("chat_error", { message: REFUSAL_TEXT });
      expect(onError).toHaveBeenCalledOnce();
    });

    it("logs but does not report a refusal the retry fixes", async () => {
      const { log, error, onError } = spies();
      stubRevecto(refusal, pdf);

      await onlyPdf([toolTurn([["a", input]]), toolTurn([["b", input]]), textTurn()], { onError });

      expect(log).toHaveBeenCalledWith("chat_refused", { message: REFUSAL_TEXT });
      expect(error).not.toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
    });

    it("logs but does not report a refused pasted document", async () => {
      const { log, error, onError } = spies();
      stubRevecto(refusal);

      await onlyPdf([toolTurn([["a", input]])], { retryOnRefusal: false, onError });

      expect(log).toHaveBeenCalledWith("chat_refused", { message: REFUSAL_TEXT });
      expect(error).not.toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
    });
  });

  describe("with pasted HTML", () => {
    const pasted = (turns) => onlyPdf(turns, { retryOnRefusal: false });

    it("shows a refusal's reason and ends with no retry", async () => {
      const upstream = stubRevecto(refusal);

      const { provider, events } = await pasted([toolTurn([["a", input]])]);

      expect(choices(provider)).toEqual(["auto"]);
      expect(upstream).toHaveBeenCalledOnce();
      expect(results(events)).toEqual([
        ["a", { error: "Forme can't render this document.", unsupported: ["box-shadow"], adjust: true }],
      ]);
    });

    it("goes to the summary on success: auto, none", async () => {
      stubRevecto(pdf);

      const { provider } = await pasted([toolTurn([["a", input]]), textTurn()]);

      expect(choices(provider)).toEqual(["auto", "none"]);
    });

    it("gives the plain line on invalid input, with no retry", async () => {
      const upstream = stubRevecto(pdf);

      const { provider, events } = await pasted([toolTurn([["a", "{}"]])]);

      expect(upstream).not.toHaveBeenCalled();
      expect(provider.requests).toHaveLength(1);
      expect(results(events).at(-1)).toEqual(["a", RENDER_FAILED]);
    });
  });

  it.each([
    ["model-written", true],
    ["pasted", false],
  ])("gives %s documents the plain line on another Revecto status and a thrown fetch", async (_, retryOnRefusal) => {
    stubRevecto(() => new Response("secret", { status: 500 }));
    const status = await onlyPdf([toolTurn([["a", input]])], { retryOnRefusal });

    expect(status.provider.requests).toHaveLength(1);
    expect(results(status.events).at(-1)).toEqual(["a", RENDER_FAILED]);

    stubRevecto(() => {
      throw new Error("connection refused");
    });
    const thrown = await onlyPdf([toolTurn([["a", input]])], { retryOnRefusal });

    expect(thrown.provider.requests).toHaveLength(1);
    expect(results(thrown.events).at(-1)).toEqual(["a", RENDER_FAILED]);
  });

  it("makes one Revecto request for two tool calls in a turn, and the extra one leaves no card", async () => {
    const upstream = stubRevecto(pdf);

    const { provider, events } = await onlyPdf([toolTurn([["a", input], ["b", input]]), textTurn()]);

    expect(upstream).toHaveBeenCalledOnce();
    expect(provider.requests[1].messages.at(-1).results[1]).toEqual({
      id: "b",
      content: "Only one document per request.",
      isError: true,
    });
    expect(results(events)[1]).toEqual(["b", RETRYING]);
    expect(results(events)).toHaveLength(2);
  });

  it("treats a tool with another name like an extra one", async () => {
    const upstream = stubRevecto(pdf);
    const turn = toolTurn([["other", input], ["a", input]]);
    turn.at(-1).toolCalls[0].name = "unknown";

    const { provider, events } = await onlyPdf([turn, textTurn()]);

    expect(upstream).toHaveBeenCalledOnce();
    expect(results(events)[0]).toEqual(["other", RETRYING]);
    expect(results(events)[1][1].filename).toBe("report.pdf");
    expect(provider.requests[1].messages.at(-1).results[0].content).toBe("Only one document per request.");
  });

  it("ends with the plain line when the turn's only tool has another name", async () => {
    const upstream = stubRevecto(pdf);
    const turn = toolTurn([["other", input]]);
    turn.at(-1).toolCalls[0].name = "unknown";

    const { provider, events } = await onlyPdf([turn]);

    expect(upstream).not.toHaveBeenCalled();
    expect(provider.requests).toHaveLength(1);
    expect(results(events).at(-1)).toEqual(["other", RENDER_FAILED]);
  });

  it("gives a cut-off tool Document too long, with no RUN_ERROR and no render", async () => {
    const upstream = stubRevecto(pdf);
    const cut = toolTurn([["a", '{"html":']], { stopReason: "other", detail: "max_tokens" });

    const { events } = await onlyPdf([cut]);

    expect(upstream).not.toHaveBeenCalled();
    expect(results(events)).toEqual([["a", TOO_LONG]]);
    expect(events.map((e) => e.type)).not.toContain("RUN_ERROR");
  });

  it("gives the open tool the plain line, reports it and hides the error when the stream throws", async () => {
    const onError = vi.fn();
    const error = new Error("secret provider detail");
    const provider = {
      ...fakeProvider(),
      async *stream() {
        yield { type: "tool-start", id: "a", name: "render_pdf" };
        throw error;
      },
    };

    const response = handleChat({ messages: userHi }, env, {
      createProvider: () => provider,
      onlyPdf: true,
      publicErrors: true,
      onError,
    });
    const events = await readEvents(response);

    expect(results(events)).toEqual([["a", RENDER_FAILED]]);
    expect(events.map((e) => e.type)).not.toContain("RUN_ERROR");
    expect(onError).toHaveBeenCalledWith(error);
  });

  it("gives the open tool the plain line on a missing finish", async () => {
    const { events } = await onlyPdf([[{ type: "tool-start", id: "a", name: "render_pdf" }]]);

    expect(results(events)).toEqual([["a", RENDER_FAILED]]);
    expect(events.map((e) => e.type)).not.toContain("RUN_ERROR");
  });

  it("gives the retrying tool the plain line when the retry call throws", async () => {
    stubRevecto(refusal);

    const { events } = await onlyPdf([toolTurn([["a", input]])]);

    expect(results(events)).toEqual([
      ["a", RETRYING],
      ["a", RENDER_FAILED],
    ]);
  });

  it("gives a public RUN_ERROR when the first call throws before a tool", async () => {
    const response = handleChat({ messages: userHi }, env, {
      createProvider: () => failing(new Error("secret provider detail")),
      onlyPdf: true,
      publicErrors: true,
    });

    expect(await readEvents(response)).toEqual([{ type: "RUN_ERROR", message: PUBLIC_ERROR }]);
  });
});

describe("handleChat with publicErrors", () => {
  it("hides the provider's text, logs it and reports it", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const onError = vi.fn();
    const error = new Error("401 secret provider detail");

    const response = handleChat({ messages: userHi }, env, {
      createProvider: () => failing(error),
      publicErrors: true,
      onError,
    });

    expect(await readEvents(response)).toEqual([{ type: "RUN_ERROR", message: PUBLIC_ERROR }]);
    expect(log).toHaveBeenCalledWith("chat_error", { message: "401 secret provider detail" });
    expect(onError).toHaveBeenCalledWith(error);
  });

  it("hides an internal stop too", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    const { events } = await chat([toolTurn([["a", "{"]], { stopReason: "other", detail: "pause_turn" })], {
      publicErrors: true,
    });

    expect(events.at(-1)).toEqual({ type: "RUN_ERROR", message: PUBLIC_ERROR });
  });

  it("gives the daily-limit line for the workspace-limit error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(
      new Error('400 {"type":"error","error":{"message":"You have reached your specified workspace API usage limits."}}'),
      { status: 400 },
    );

    const response = handleChat({ messages: userHi }, env, {
      createProvider: () => failing(error),
      publicErrors: true,
    });

    expect(await readEvents(response)).toEqual([{ type: "RUN_ERROR", message: DAILY_LIMIT_LINE }]);
  });
});
