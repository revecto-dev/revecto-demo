import { describe, expect, it, vi } from "vitest";
import { createProvider } from "./anthropic.js";

const tool = { name: "render_pdf", description: "Render", schema: { type: "object" } };

const text = (index, chunks) => [
  { type: "content_block_start", index, content_block: { type: "text", text: "" } },
  ...chunks.map((t) => ({ type: "content_block_delta", index, delta: { type: "text_delta", text: t } })),
  { type: "content_block_stop", index },
];

const toolUse = (index, id, chunks) => [
  { type: "content_block_start", index, content_block: { type: "tool_use", id, name: "render_pdf", input: {} } },
  ...chunks.map((p) => ({ type: "content_block_delta", index, delta: { type: "input_json_delta", partial_json: p } })),
  { type: "content_block_stop", index },
];

const thinking = (index) => [
  { type: "content_block_start", index, content_block: { type: "thinking", thinking: "", signature: "" } },
  { type: "content_block_delta", index, delta: { type: "signature_delta", signature: "sig" } },
  { type: "content_block_stop", index },
];

function fakeClient(events, stopReason = "end_turn", completion) {
  const requests = [];
  const create = vi.fn((params) => {
    requests.push(params);
    if (!params.stream) return completion;
    return {
      async *[Symbol.asyncIterator]() {
        yield {
          type: "message_start",
          message: { usage: { input_tokens: 10, cache_read_input_tokens: 7, cache_creation_input_tokens: 3 } },
        };
        yield* events;
        yield { type: "message_delta", delta: { stop_reason: stopReason }, usage: { output_tokens: 5 } };
        yield { type: "message_stop" };
      },
    };
  });
  return { client: { messages: { create } }, requests };
}

const provider = (client) => createProvider({}, { client, model: "claude-haiku-5-5" });

async function collect(client, toolChoice = "auto") {
  const out = [];
  const stream = provider(client).stream({
    system: "SYSTEM",
    messages: [{ role: "user", content: "hi" }],
    tool,
    toolChoice,
    maxTokens: 100,
  });
  for await (const event of stream) out.push(event);
  return out;
}

describe("anthropic toMessages", () => {
  const { toMessages } = createProvider({}, { client: {}, model: "m" });

  it("maps users, assistants with tool calls and merged tool results, without ids", () => {
    const pdf = JSON.stringify({ filename: "a.pdf", bytes: 3, pdf_base64: "QUJD" });
    const messages = [
      { id: "u1", role: "user", content: "make two PDFs" },
      {
        id: "a1",
        role: "assistant",
        content: "Sure",
        toolCalls: [
          { id: "c1", type: "function", function: { name: "render_pdf", arguments: '{"html":"x","filename":"a.pdf"}' } },
          { id: "c2", type: "function", function: { name: "render_pdf", arguments: '{"html":"y","filename":"b.pdf"}' } },
        ],
      },
      { id: "t1", role: "tool", toolCallId: "c1", content: pdf },
      { id: "t2", role: "tool", toolCallId: "c2", content: JSON.stringify({ error: "bad" }), error: "bad" },
      { id: "a2", role: "assistant", content: "Here they are" },
      { id: "s1", role: "system", content: "ignored" },
      { id: "d1", role: "developer", content: "ignored" },
    ];

    expect(toMessages(messages)).toEqual([
      { role: "user", content: "make two PDFs" },
      {
        role: "assistant",
        content: [
          { type: "text", text: "Sure" },
          { type: "tool_use", id: "c1", name: "render_pdf", input: { html: "x", filename: "a.pdf" } },
          { type: "tool_use", id: "c2", name: "render_pdf", input: { html: "y", filename: "b.pdf" } },
        ],
      },
      {
        role: "user",
        content: [
          { type: "tool_result", tool_use_id: "c1", content: "Saved a.pdf (3 bytes)", is_error: false },
          { type: "tool_result", tool_use_id: "c2", content: "bad", is_error: true },
        ],
      },
      { role: "assistant", content: [{ type: "text", text: "Here they are" }] },
    ]);
  });

  it("drops a tool call without a tool message and one with unparsable arguments", () => {
    const messages = [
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
      { id: "u2", role: "user", content: "again" },
    ];

    expect(toMessages(messages)).toEqual([
      { role: "user", content: "go" },
      { role: "user", content: "again" },
    ]);
  });
});

describe("anthropic stream", () => {
  it("sends the model, effort, cached system prompt, eager tool and no beta fields", async () => {
    const { client, requests } = fakeClient(text(0, ["Hi"]));

    await collect(client);

    const [request] = requests;
    expect(request.model).toBe("claude-haiku-5-5");
    expect(request.max_tokens).toBe(100);
    expect(request.stream).toBe(true);
    expect(request.output_config).toEqual({ effort: "medium" });
    expect(request.system).toEqual([{ type: "text", text: "SYSTEM", cache_control: { type: "ephemeral" } }]);
    expect(request.tools).toEqual([
      { name: "render_pdf", description: "Render", eager_input_streaming: true, input_schema: { type: "object" } },
    ]);
    expect(request.tool_choice).toEqual({ type: "auto", disable_parallel_tool_use: true });
    expect(request).not.toHaveProperty("betas");
    expect(request).not.toHaveProperty("fallbacks");
  });

  it("maps toolChoice none", async () => {
    const { client, requests } = fakeClient(text(0, ["Hi"]));

    await collect(client, "none");

    expect(requests[0].tool_choice).toEqual({ type: "none" });
  });

  it("translates text, with end and usage on finish", async () => {
    const { client } = fakeClient(text(0, ["Hel", "lo"]));

    expect(await collect(client)).toEqual([
      { type: "text-start" },
      { type: "text", delta: "Hel" },
      { type: "text", delta: "lo" },
      { type: "text-end" },
      {
        type: "finish",
        stopReason: "end",
        detail: "end_turn",
        assistantTurn: { role: "assistant", content: [{ type: "text", text: "Hello" }] },
        toolCalls: [],
        usage: { input: 10, output: 5, cacheRead: 7, cacheWrite: 3 },
      },
    ]);
  });

  it("translates a tool call and keeps thinking in the assistant turn", async () => {
    const { client } = fakeClient([...thinking(0), ...toolUse(1, "tu1", ['{"html":', '"x"}'])], "tool_use");

    const out = await collect(client);

    expect(out.slice(0, -1)).toEqual([
      { type: "tool-start", id: "tu1", name: "render_pdf" },
      { type: "tool-args", id: "tu1", delta: '{"html":' },
      { type: "tool-args", id: "tu1", delta: '"x"}' },
      { type: "tool-end", id: "tu1" },
    ]);
    const finish = out.at(-1);
    expect(finish.stopReason).toBe("tool");
    expect(finish.toolCalls).toEqual([{ id: "tu1", name: "render_pdf", rawArgs: '{"html":"x"}' }]);
    expect(finish.assistantTurn.content).toEqual([
      { type: "thinking", thinking: "", signature: "sig" },
      { type: "tool_use", id: "tu1", name: "render_pdf", input: { html: "x" } },
    ]);
  });

  it("keeps an empty input for malformed tool JSON, with the raw arguments", async () => {
    const { client } = fakeClient(toolUse(0, "tu1", ['{"html":']), "tool_use");

    const finish = (await collect(client)).at(-1);

    expect(finish.assistantTurn.content[0].input).toEqual({});
    expect(finish.toolCalls[0].rawArgs).toBe('{"html":');
  });

  it("maps any other stop to other, with the detail", async () => {
    const { client } = fakeClient(toolUse(0, "tu1", ['{"html":']), "max_tokens");

    const finish = (await collect(client)).at(-1);

    expect(finish.stopReason).toBe("other");
    expect(finish.detail).toBe("max_tokens");
  });
});

describe("anthropic toolResultTurn", () => {
  it("merges results into one user message", () => {
    const { toolResultTurn } = createProvider({}, { client: {}, model: "m" });

    expect(
      toolResultTurn([
        { id: "a", content: "ok", isError: false },
        { id: "b", content: "bad", isError: true },
      ]),
    ).toEqual([
      {
        role: "user",
        content: [
          { type: "tool_result", tool_use_id: "a", content: "ok", is_error: false },
          { type: "tool_result", tool_use_id: "b", content: "bad", is_error: true },
        ],
      },
    ]);
  });
});

describe("anthropic complete", () => {
  it("sends the pre-check settings and reads text blocks", async () => {
    const { client, requests } = fakeClient([], "end_turn", {
      content: [{ type: "thinking", thinking: "hm" }, { type: "text", text: "No" }],
    });

    const answer = await provider(client).complete({ system: "SYS", prompt: "write a poem" });

    expect(answer).toBe("No");
    expect(requests[0]).toEqual({
      model: "claude-haiku-5-5",
      max_tokens: 16,
      thinking: { type: "disabled" },
      output_config: { effort: "low" },
      system: "SYS",
      messages: [{ role: "user", content: "write a poem" }],
    });
  });
});
