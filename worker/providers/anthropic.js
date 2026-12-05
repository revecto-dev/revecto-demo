import Anthropic from "@anthropic-ai/sdk";
import { summary } from "../../src/tool-summary.js";
import { EFFORT } from "../config.js";
import { parseJson, replayableCallIds } from "./history.js";

const PRE_CHECK_MAX_TOKENS = 16;
const STOP_REASONS = { end_turn: "end", tool_use: "tool" };

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function toMessages(messages) {
  const kept = replayableCallIds(messages);
  const out = [];

  for (const m of messages) {
    if (m.role === "user") {
      out.push({ role: "user", content: m.content });
    } else if (m.role === "assistant") {
      const content = [];
      if (typeof m.content === "string" && m.content.length > 0) {
        content.push({ type: "text", text: m.content });
      }
      for (const call of m.toolCalls ?? []) {
        if (!kept.has(call.id)) continue;
        content.push({ type: "tool_use", id: call.id, name: call.function.name, input: parseJson(call.function.arguments) });
      }
      if (content.length > 0) out.push({ role: "assistant", content });
    } else if (m.role === "tool" && kept.has(m.toolCallId)) {
      const result = {
        type: "tool_result",
        tool_use_id: m.toolCallId,
        content: summary(m.content),
        is_error: !!m.error,
      };
      const last = out.at(-1);
      if (last?.role === "user" && Array.isArray(last.content) && last.content[0]?.type === "tool_result") {
        last.content.push(result);
      } else {
        out.push({ role: "user", content: [result] });
      }
    }
  }
  return out;
}

const usageOf = (raw) => ({
  input: raw.input_tokens ?? 0,
  output: raw.output_tokens ?? 0,
  cacheRead: raw.cache_read_input_tokens ?? 0,
  cacheWrite: raw.cache_creation_input_tokens ?? 0,
});

/**
 * Translates raw Claude stream events to provider events and accumulates the assistant turn.
 * A tool_use block whose JSON does not parse to an object keeps `input: {}`, so the call still
 * gets a tool result. Blocks are addressed by index, since deltas and stops carry only that.
 */
async function* translate(stream) {
  const content = [];
  const raw = new Map();
  const toolCalls = [];
  const usage = {};
  let stopReason = null;
  for await (const event of stream) {
    if (event.type === "message_start") {
      Object.assign(usage, event.message?.usage);
    } else if (event.type === "content_block_start") {
      const block = { ...event.content_block };
      content[event.index] = block;
      if (block.type === "text") {
        yield { type: "text-start" };
      } else if (block.type === "tool_use") {
        raw.set(event.index, "");
        yield { type: "tool-start", id: block.id, name: block.name };
      }
    } else if (event.type === "content_block_delta") {
      const block = content[event.index];
      const { delta } = event;
      if (delta.type === "text_delta" && block?.type === "text") {
        block.text += delta.text;
        yield { type: "text", delta: delta.text };
      } else if (delta.type === "citations_delta" && block?.type === "text") {
        block.citations = [...(block.citations ?? []), delta.citation];
      } else if (delta.type === "thinking_delta" && block?.type === "thinking") {
        block.thinking += delta.thinking;
      } else if (delta.type === "signature_delta" && block?.type === "thinking") {
        block.signature = delta.signature;
      } else if (delta.type === "input_json_delta" && block?.type === "tool_use") {
        raw.set(event.index, raw.get(event.index) + delta.partial_json);
        yield { type: "tool-args", id: block.id, delta: delta.partial_json };
      }
    } else if (event.type === "content_block_stop") {
      const block = content[event.index];
      if (block?.type === "text") {
        yield { type: "text-end" };
      } else if (block?.type === "tool_use") {
        const rawArgs = raw.get(event.index);
        const input = parseJson(rawArgs);
        block.input = isObject(input) ? input : {};
        toolCalls.push({ id: block.id, name: block.name, rawArgs });
        yield { type: "tool-end", id: block.id };
      }
    } else if (event.type === "message_delta") {
      stopReason = event.delta.stop_reason;
      Object.assign(usage, event.usage);
    }
  }
  yield {
    type: "finish",
    stopReason: STOP_REASONS[stopReason] ?? "other",
    detail: stopReason,
    assistantTurn: { role: "assistant", content },
    toolCalls,
    usage: usageOf(usage),
  };
}

/** The Anthropic adapter: `deps.client` replaces the SDK client and `deps.model` is the model id. */
export function createProvider(env, deps = {}) {
  const client = deps.client ?? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const model = deps.model;
  return {
    model,
    toMessages,
    async *stream({ system, messages, tool, toolChoice, maxTokens }) {
      const stream = await client.messages.create({
        model,
        max_tokens: maxTokens,
        output_config: { effort: EFFORT },
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        tools: [
          {
            name: tool.name,
            description: tool.description,
            eager_input_streaming: true,
            input_schema: tool.schema,
          },
        ],
        tool_choice: toolChoice === "none" ? { type: "none" } : { type: "auto", disable_parallel_tool_use: true },
        messages,
        stream: true,
      });
      yield* translate(stream);
    },
    toolResultTurn: (results) => [
      {
        role: "user",
        content: results.map((r) => ({
          type: "tool_result",
          tool_use_id: r.id,
          content: r.content,
          is_error: r.isError,
        })),
      },
    ],
    async complete({ system, prompt }) {
      const response = await client.messages.create({
        model,
        max_tokens: PRE_CHECK_MAX_TOKENS,
        thinking: { type: "disabled" },
        output_config: { effort: "low" },
        system,
        messages: [{ role: "user", content: prompt }],
      });
      return response.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("");
    },
  };
}
