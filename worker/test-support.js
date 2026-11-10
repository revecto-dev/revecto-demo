import { expect } from "vitest";

/** The AG-UI events of a chat response. */
export async function readEvents(response) {
  const body = await response.text();
  return body
    .split("\n\n")
    .filter(Boolean)
    .map((line) => {
      expect(line.startsWith("data: ")).toBe(true);
      return JSON.parse(line.slice("data: ".length));
    });
}

const usage = { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 };

/** A summary the page can draw: an OpenUI program starting with `root =`. */
export const SUMMARY = 'root = Card([t])\nt = TextContent("Saved")';

/** One scripted provider turn that answers with text. */
export const textTurn = (text = "Done", stopReason = "end", detail = "end_turn") => [
  { type: "text-start" },
  { type: "text", delta: text },
  { type: "text-end" },
  { type: "finish", stopReason, detail, assistantTurn: { role: "assistant", content: text }, toolCalls: [], usage },
];

/** One scripted provider turn that calls tools: `calls` are `[id, input]`, a string input being raw arguments. */
export const toolTurn = (calls, { text, stopReason = "tool", detail = "tool_use" } = {}) => {
  const toolCalls = calls.map(([id, input]) => ({
    id,
    name: "render_pdf",
    rawArgs: typeof input === "string" ? input : JSON.stringify(input),
  }));
  return [
    ...(text ? [{ type: "text-start" }, { type: "text", delta: text }, { type: "text-end" }] : []),
    ...toolCalls.flatMap(({ id, name, rawArgs }) => [
      { type: "tool-start", id, name },
      { type: "tool-args", id, delta: rawArgs },
      { type: "tool-end", id },
    ]),
    {
      type: "finish",
      stopReason,
      detail,
      assistantTurn: { role: "assistant", content: toolCalls.map(({ id }) => id) },
      toolCalls,
      usage,
    },
  ];
};

/** A provider that plays `turns` and records its stream requests and pre-check prompts. */
export function fakeProvider(turns = [], { complete = async () => "yes" } = {}) {
  const requests = [];
  const prompts = [];
  return {
    model: "fake-model",
    requests,
    prompts,
    toMessages: (messages) => messages.map(({ role, content }) => ({ role, content })),
    async *stream(request) {
      requests.push(structuredClone(request));
      const turn = turns[requests.length - 1];
      if (!turn) throw new Error("unexpected model call");
      yield* turn;
    },
    toolResultTurn: (results) => [{ role: "tool-results", results }],
    complete: (request) => {
      prompts.push(request);
      return complete(request);
    },
  };
}
