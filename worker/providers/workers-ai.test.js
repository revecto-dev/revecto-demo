import { describe, expect, it, vi } from "vitest";
import { createProvider } from "./workers-ai.js";

const env = { CLOUDFLARE_ACCOUNT_ID: "acct", CLOUDFLARE_AI_TOKEN: "tok" };
const MODEL = "@cf/zai-org/glm-4.7-flash";
const tool = { name: "render_pdf", description: "Render", schema: { type: "object" } };
const ARGS = '{"html":"<p>x</p>","filename":"a.pdf"}';

const sse = (chunks) => [...chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`), "data: [DONE]\n\n"].join("");

const delta = (d, finish_reason = null) => ({ choices: [{ index: 0, delta: d, finish_reason }] });

/** GLM's chunks: reasoning first, whole arguments, finish_reason repeated on trailing chunks. */
const glmToolChunks = [
  delta({ role: "assistant", reasoning_content: "The user wants" }),
  delta({ reasoning_content: " a PDF." }),
  delta({
    tool_calls: [{ id: "chatcmpl-tool-1", index: 0, type: "function", function: { name: "render_pdf", arguments: ARGS } }],
  }),
  delta({}, "tool_calls"),
  delta({}, "tool_calls"),
];

function respond(body, status = 200) {
  return vi.fn(async () => new Response(body, { status }));
}

async function collect(fetch, toolChoice = "auto") {
  const out = [];
  const stream = createProvider(env, { fetch, model: MODEL }).stream({
    system: "SYSTEM",
    messages: [{ role: "user", content: "hi" }],
    tool,
    toolChoice,
    maxTokens: 100,
  });
  for await (const event of stream) out.push(event);
  return out;
}

describe("workers-ai toMessages", () => {
  const { toMessages } = createProvider(env, { fetch: vi.fn(), model: MODEL });

  it("maps assistants with tool_calls and tool results as summaries", () => {
    const pdf = JSON.stringify({ filename: "a.pdf", bytes: 3, pdf_base64: "QUJD" });
    const call = { name: "render_pdf", arguments: '{"html":"x"}' };

    expect(
      toMessages([
        { id: "u1", role: "user", content: "go" },
        { id: "a1", role: "assistant", content: "", toolCalls: [{ id: "c1", type: "function", function: call }] },
        { id: "t1", role: "tool", toolCallId: "c1", content: pdf },
        { id: "a2", role: "assistant", content: "Done" },
        { id: "s1", role: "system", content: "ignored" },
      ]),
    ).toEqual([
      { role: "user", content: "go" },
      { role: "assistant", content: "", tool_calls: [{ id: "c1", type: "function", function: call }] },
      { role: "tool", tool_call_id: "c1", content: "Saved a.pdf (3 bytes)" },
      { role: "assistant", content: "Done" },
    ]);
  });

  it("drops a cut-off tool call with its tool message", () => {
    expect(
      toMessages([
        { id: "u1", role: "user", content: "go" },
        {
          id: "a1",
          role: "assistant",
          content: "",
          toolCalls: [
            { id: "c1", type: "function", function: { name: "render_pdf", arguments: '{"html":"x"' } },
            { id: "c2", type: "function", function: { name: "render_pdf", arguments: "{}" } },
          ],
        },
        { id: "t1", role: "tool", toolCallId: "c1", content: JSON.stringify({ error: "invalid tool input" }) },
      ]),
    ).toEqual([{ role: "user", content: "go" }]);
  });
});

describe("workers-ai stream", () => {
  it("posts OpenAI-format tools and tool_choice to the account's endpoint", async () => {
    const fetch = respond(sse(glmToolChunks));

    await collect(fetch, "none");

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.cloudflare.com/client/v4/accounts/acct/ai/v1/chat/completions");
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body)).toEqual({
      model: MODEL,
      stream: true,
      max_tokens: 100,
      messages: [
        { role: "system", content: "SYSTEM" },
        { role: "user", content: "hi" },
      ],
      tools: [{ type: "function", function: { name: "render_pdf", description: "Render", parameters: { type: "object" } } }],
      tool_choice: "none",
    });
  });

  it("translates GLM's whole arguments, ignoring reasoning and repeated finish reasons", async () => {
    const out = await collect(respond(sse(glmToolChunks)));

    expect(out).toEqual([
      { type: "tool-start", id: "chatcmpl-tool-1", name: "render_pdf" },
      { type: "tool-args", id: "chatcmpl-tool-1", delta: ARGS },
      { type: "tool-end", id: "chatcmpl-tool-1" },
      {
        type: "finish",
        stopReason: "tool",
        detail: "tool_calls",
        assistantTurn: {
          role: "assistant",
          content: "",
          tool_calls: [{ id: "chatcmpl-tool-1", type: "function", function: { name: "render_pdf", arguments: ARGS } }],
        },
        toolCalls: [{ id: "chatcmpl-tool-1", name: "render_pdf", rawArgs: ARGS }],
        usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      },
    ]);
  });

  it("joins arguments split in pieces, by index", async () => {
    const piece = (index, args, extra = {}) =>
      delta({ tool_calls: [{ index, ...extra, function: { ...(extra.id ? { name: "render_pdf" } : {}), arguments: args } }] });
    const fetch = respond(
      sse([
        piece(0, '{"html"', { id: "a" }),
        piece(1, '{"filename"', { id: "b" }),
        piece(0, ':"x"}'),
        piece(1, ':"y"}'),
        delta({}, "tool_calls"),
      ]),
    );

    const finish = (await collect(fetch)).at(-1);

    expect(finish.toolCalls).toEqual([
      { id: "a", name: "render_pdf", rawArgs: '{"html":"x"}' },
      { id: "b", name: "render_pdf", rawArgs: '{"filename":"y"}' },
    ]);
  });

  it("translates text, with usage, and closes text before a tool", async () => {
    const fetch = respond(
      sse([
        delta({ content: "Sure" }),
        delta({ tool_calls: [{ id: "a", index: 0, function: { name: "render_pdf", arguments: "{}" } }] }),
        { ...delta({}, "tool_calls"), usage: { prompt_tokens: 11, completion_tokens: 22 } },
      ]),
    );

    const out = await collect(fetch);

    expect(out.map((e) => e.type)).toEqual(["text-start", "text", "text-end", "tool-start", "tool-args", "tool-end", "finish"]);
    expect(out.at(-1).usage).toEqual({ input: 11, output: 22, cacheRead: 0, cacheWrite: 0 });
    expect(out.at(-1).assistantTurn.content).toBe("Sure");
  });

  it("reads a chunk split across network reads", async () => {
    const body = sse([delta({ content: "héllo" }), delta({}, "stop")]);
    const bytes = new TextEncoder().encode(body);
    const stream = new ReadableStream({
      start(controller) {
        for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
        controller.close();
      },
    });

    const out = await collect(vi.fn(async () => new Response(stream)));

    expect(out.map((e) => e.delta).filter(Boolean)).toEqual(["héllo"]);
    expect(out.at(-1).stopReason).toBe("end");
  });

  it("maps length to other, with the detail", async () => {
    const finish = (await collect(respond(sse([delta({ content: "x" }, "length")])))).at(-1);

    expect(finish.stopReason).toBe("other");
    expect(finish.detail).toBe("length");
  });

  it("throws on an error response", async () => {
    await expect(collect(respond("nope", 401))).rejects.toThrow("Workers AI 401: nope");
  });
});

describe("workers-ai toolResultTurn", () => {
  it("gives one tool message per result", () => {
    const { toolResultTurn } = createProvider(env, { fetch: vi.fn(), model: MODEL });

    expect(
      toolResultTurn([
        { id: "a", content: "ok", isError: false },
        { id: "b", content: "bad", isError: true },
      ]),
    ).toEqual([
      { role: "tool", tool_call_id: "a", content: "ok" },
      { role: "tool", tool_call_id: "b", content: "bad" },
    ]);
  });
});

describe("workers-ai complete", () => {
  it("sends the pre-check budget and reads message.content", async () => {
    const fetch = respond(JSON.stringify({ choices: [{ message: { content: "yes", reasoning_content: "hm" } }] }));

    const answer = await createProvider(env, { fetch, model: MODEL }).complete({ system: "SYS", prompt: "pdf please" });

    expect(answer).toBe("yes");
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      model: MODEL,
      max_tokens: 2048,
      messages: [
        { role: "system", content: "SYS" },
        { role: "user", content: "pdf please" },
      ],
    });
  });

  it("gives empty text for a null content", async () => {
    const fetch = respond(JSON.stringify({ choices: [{ message: { content: null } }] }));

    expect(await createProvider(env, { fetch, model: MODEL }).complete({ system: "S", prompt: "P" })).toBe("");
  });
});
