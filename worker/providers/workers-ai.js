import { summary } from "../../src/tool-summary.js";
import { replayableCallIds } from "./history.js";

const PRE_CHECK_MAX_TOKENS = 2048;
const ERROR_BODY_CHARS = 500;
const STOP_REASONS = { stop: "end", tool_calls: "tool" };

function toMessages(messages) {
  const kept = replayableCallIds(messages);
  const out = [];

  for (const m of messages) {
    if (m.role === "user") {
      out.push({ role: "user", content: m.content });
    } else if (m.role === "assistant") {
      const tool_calls = (m.toolCalls ?? [])
        .filter((call) => kept.has(call.id))
        .map((call) => ({ id: call.id, type: "function", function: call.function }));
      const content = typeof m.content === "string" ? m.content : "";
      if (content.length === 0 && tool_calls.length === 0) continue;
      out.push({ role: "assistant", content, ...(tool_calls.length > 0 ? { tool_calls } : {}) });
    } else if (m.role === "tool" && kept.has(m.toolCallId)) {
      out.push({ role: "tool", tool_call_id: m.toolCallId, content: summary(m.content) });
    }
  }
  return out;
}

/** Yields the parsed `data:` chunks of an SSE body until `[DONE]`; lines can span network reads. */
async function* sseChunks(body) {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const bytes of body) {
    buffer += decoder.decode(bytes, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice("data:".length).trim();
      if (data === "[DONE]") return;
      yield JSON.parse(data);
    }
  }
}

/**
 * Translates OpenAI-format chunks to provider events. Tool arguments can arrive whole or in
 * pieces, addressed by `index`; `finish_reason` can repeat on trailing chunks. `reasoning_content`
 * is ignored.
 */
async function* translate(chunks) {
  const calls = new Map();
  let content = "";
  let textOpen = false;
  let finishReason = null;
  let usage = {};
  for await (const chunk of chunks) {
    if (chunk.usage) usage = chunk.usage;
    const choice = chunk.choices?.[0];
    if (!choice) continue;
    const delta = choice.delta ?? {};
    if (delta.content) {
      if (!textOpen) {
        textOpen = true;
        yield { type: "text-start" };
      }
      content += delta.content;
      yield { type: "text", delta: delta.content };
    }
    for (const piece of delta.tool_calls ?? []) {
      if (textOpen) {
        textOpen = false;
        yield { type: "text-end" };
      }
      let call = calls.get(piece.index);
      if (!call) {
        call = { id: piece.id ?? crypto.randomUUID(), name: piece.function?.name, rawArgs: "" };
        calls.set(piece.index, call);
        yield { type: "tool-start", id: call.id, name: call.name };
      }
      if (piece.function?.arguments) {
        call.rawArgs += piece.function.arguments;
        yield { type: "tool-args", id: call.id, delta: piece.function.arguments };
      }
    }
    finishReason = choice.finish_reason ?? finishReason;
  }
  if (textOpen) yield { type: "text-end" };
  const toolCalls = [...calls.values()];
  for (const call of toolCalls) yield { type: "tool-end", id: call.id };
  yield {
    type: "finish",
    stopReason: STOP_REASONS[finishReason] ?? "other",
    detail: finishReason,
    assistantTurn: {
      role: "assistant",
      content,
      tool_calls: toolCalls.map((call) => ({
        id: call.id,
        type: "function",
        function: { name: call.name, arguments: call.rawArgs },
      })),
    },
    toolCalls,
    usage: { input: usage.prompt_tokens ?? 0, output: usage.completion_tokens ?? 0, cacheRead: 0, cacheWrite: 0 },
  };
}

/** The Workers AI REST adapter: `deps.fetch` replaces fetch and `deps.model` is the model id. */
export function createProvider(env, deps = {}) {
  const model = deps.model;

  async function post(body) {
    const doFetch = deps.fetch ?? fetch;
    const response = await doFetch(
      `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/v1/chat/completions`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${env.CLOUDFLARE_AI_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, ...body }),
      },
    );
    if (!response.ok) {
      throw new Error(`Workers AI ${response.status}: ${(await response.text()).slice(0, ERROR_BODY_CHARS)}`);
    }
    return response;
  }

  return {
    model,
    toMessages,
    async *stream({ system, messages, tool, toolChoice, maxTokens }) {
      const response = await post({
        stream: true,
        max_tokens: maxTokens,
        messages: [{ role: "system", content: system }, ...messages],
        tools: [
          { type: "function", function: { name: tool.name, description: tool.description, parameters: tool.schema } },
        ],
        tool_choice: toolChoice,
      });
      yield* translate(sseChunks(response.body));
    },
    toolResultTurn: (results) =>
      results.map((r) => ({ role: "tool", tool_call_id: r.id, content: r.content })),
    async complete({ system, prompt }) {
      const response = await post({
        max_tokens: PRE_CHECK_MAX_TOKENS,
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt },
        ],
      });
      const data = await response.json();
      return data.choices?.[0]?.message?.content ?? "";
    },
  };
}
