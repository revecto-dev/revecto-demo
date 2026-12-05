import {
  DAILY_LIMIT_LINE,
  DOCUMENT_TOO_LONG_LINE,
  FORME_REFUSED_LINE,
  MAX_CALLS,
  MAX_TOKENS,
  NOT_A_PDF_LINE,
  PUBLIC_ERROR_LINE,
  RENDER_FAILED_LINE,
  RENDER_REFUSED_TWICE_LINE,
  SUMMARY_FALLBACK_LINE,
} from "./config.js";
import { systemPrompt } from "./generated/system-prompt.js";
import { summary } from "../src/tool-summary.js";
import { createProviderFromEnv } from "./providers/index.js";
import { parseJson } from "./providers/history.js";
import { renderPdf } from "./render-pdf.js";

const ONLY_ONE_DOCUMENT = "Only one document per request.";
const WORKSPACE_LIMIT_TEXT = "workspace API usage limits";
const RETRYING = JSON.stringify({ retrying: true });

/** The render_pdf tool in the providers' neutral shape. */
export const renderPdfTool = {
  name: "render_pdf",
  description:
    "Render a complete HTML document to a PDF file the user can download. Returns the saved file name, or the rendering error to fix.",
  schema: {
    type: "object",
    properties: {
      html: { type: "string", description: "A complete HTML document with inline CSS." },
      filename: { type: "string", description: "File name ending in .pdf." },
    },
    required: ["html", "filename"],
    additionalProperties: false,
  },
};

const encoder = new TextEncoder();
const frame = (event) => `data: ${JSON.stringify(event)}\n\n`;
const streamHeaders = { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" };

/** A complete AG-UI event stream holding one RUN_ERROR. */
export function errorStream(message) {
  return new Response(frame({ type: "RUN_ERROR", message }), { headers: streamHeaders });
}

/** A fixed line as OpenUI Lang: the page's renderer draws nothing for plain text. */
export function fixedLine(text) {
  return `root = Card([line])\nline = TextContent(${JSON.stringify(text)})`;
}

function lineEvents(text) {
  const messageId = crypto.randomUUID();
  return [
    { type: "TEXT_MESSAGE_START", messageId },
    { type: "TEXT_MESSAGE_CONTENT", messageId, delta: fixedLine(text) },
    { type: "TEXT_MESSAGE_END", messageId },
  ];
}

/** A complete AG-UI event stream holding one fixed text message. */
export function lineStream(text) {
  return new Response(lineEvents(text).map(frame).join(""), { headers: streamHeaders });
}

/**
 * Logs and reports `error`, and returns the only text a visitor may see for it. The logged
 * message holds the provider's error text, never the prompts.
 */
export function publicErrorMessage(error, onError) {
  const message = error?.message ?? String(error);
  console.error("chat_error", { message });
  onError?.(error);
  return error?.status === 400 && message.includes(WORKSPACE_LIMIT_TEXT) ? DAILY_LIMIT_LINE : PUBLIC_ERROR_LINE;
}

const SUMMARY_START = /^root\s*=/;

/** Whether a summary's leading text starts a drawable OpenUI program: `pass`, `fail`, or `wait` for more. */
function summaryStart(text) {
  const lead = text.trimStart();
  if (SUMMARY_START.test(lead)) return "pass";
  return "root".startsWith(lead) || /^root\s*$/.test(lead) ? "wait" : "fail";
}

/**
 * Forwards one provider stream as AG-UI events and returns its finish event, plus whether a tool
 * started, whether text was sent and whether text was dropped. A message starts at its first
 * visible delta, so a blank text block sends nothing. With `holdText`, text before the first tool
 * is not forwarded. With `gateSummary`, text is buffered until its start matches SUMMARY_START,
 * then sent as one delta and streamed; once it cannot match, all text of the stream is dropped.
 * `onToolStart` gets each started tool's id.
 */
async function forward(stream, emit, { holdText = false, gateSummary = false, onToolStart } = {}) {
  let messageId = null;
  let toolStarted = false;
  let textSent = false;
  let gate = gateSummary ? "wait" : "pass";
  let held = "";
  for await (const event of stream) {
    if (event.type === "finish") {
      return { finish: event, toolStarted, textSent, textDropped: gate === "fail" || held.trim() !== "" };
    }
    if (event.type.startsWith("text") && holdText && !toolStarted) continue;
    if (event.type === "text") {
      let delta = event.delta;
      if (gate === "fail") continue;
      if (gate === "wait") {
        held += delta;
        gate = summaryStart(held);
        if (gate !== "pass") continue;
        delta = held;
        held = "";
      }
      if (messageId === null) {
        if (!delta.trim()) continue;
        messageId = crypto.randomUUID();
        textSent = true;
        await emit({ type: "TEXT_MESSAGE_START", messageId });
      }
      await emit({ type: "TEXT_MESSAGE_CONTENT", messageId, delta });
    } else if (event.type === "text-end") {
      if (messageId === null) continue;
      await emit({ type: "TEXT_MESSAGE_END", messageId });
      messageId = null;
    } else if (event.type === "tool-start") {
      toolStarted = true;
      onToolStart?.(event.id);
      await emit({ type: "TOOL_CALL_START", toolCallId: event.id, toolCallName: event.name });
    } else if (event.type === "tool-args") {
      await emit({ type: "TOOL_CALL_ARGS", toolCallId: event.id, delta: event.delta });
    } else if (event.type === "tool-end") {
      await emit({ type: "TOOL_CALL_END", toolCallId: event.id });
    }
  }
  throw new Error("stream ended without a finish event");
}

const toolResultEvent = (toolCallId, content) => ({
  type: "TOOL_CALL_RESULT",
  messageId: crypto.randomUUID(),
  toolCallId,
  content,
  role: "tool",
});

const savedContent = (call, result) =>
  JSON.stringify({ filename: result.filename, bytes: result.bytes, pdf_base64: result.pdf_base64, tool_call_id: call.id });

const renderCall = (call, env) => renderPdf(parseJson(call.rawArgs), env);

async function runTool(call, env) {
  if (call.name !== renderPdfTool.name) return { ok: false, error: `unknown tool: ${call.name}` };
  return renderCall(call, env);
}

/** The unrestricted chat: runs every tool call and calls the model until it stops, up to `maxCalls`. */
async function runChat(provider, messages, env, options, emit) {
  for (let call = 1; ; call += 1) {
    const stream = provider.stream({
      system: systemPrompt,
      messages,
      tool: renderPdfTool,
      toolChoice: "auto",
      maxTokens: options.maxTokens,
    });
    const { finish } = await forward(stream, emit);
    options.onUsage?.(finish.usage, provider.model, finish.detail);

    if (finish.stopReason === "end") return;
    if (finish.stopReason !== "tool") throw new Error(`stopped: ${finish.detail}`);

    const results = [];
    for (const toolCall of finish.toolCalls) {
      const result = await runTool(toolCall, env);
      const content = result.ok ? savedContent(toolCall, result) : JSON.stringify({ error: result.error });
      await emit(toolResultEvent(toolCall.id, content));
      results.push({ id: toolCall.id, content: summary(content), isError: !result.ok });
    }
    messages.push(finish.assistantTurn, ...provider.toolResultTurn(results));

    if (call === options.maxCalls) throw new Error("too many tool calls");
  }
}

/**
 * What a PDF-only turn's render leads to: `shown` is the result the browser keeps; without it the
 * call gets a `retrying` result. `next` is `summary`, `retry`, `end`, or `fail` with its `failure` text.
 */
function renderOutcome(call, result, retryOnRefusal, retried) {
  if (result?.ok) return { next: "summary", shown: savedContent(call, result) };
  if (result?.kind === "refused" && !retryOnRefusal) {
    const shown = { error: FORME_REFUSED_LINE, unsupported: result.unsupported, adjust: true };
    return { next: "end", shown: JSON.stringify(shown) };
  }
  if (retryOnRefusal && (result?.kind === "refused" || result?.kind === "invalid")) {
    return retried ? { next: "fail", failure: RENDER_REFUSED_TWICE_LINE } : { next: "retry" };
  }
  return { next: "fail", failure: RENDER_FAILED_LINE };
}

/**
 * The PDF-only chat. `openTool` is the last started tool while it has no final result, a `retrying`
 * result not being final; whichever way the run ends, the finally block gives it `failure`, and a
 * later result for the same id replaces the `retrying` one in the browser. Text is held on every
 * call that can still start a tool.
 */
async function runOnlyPdf(provider, messages, env, options, emit) {
  const { maxCalls, maxTokens, retryOnRefusal } = options;
  let openTool = null;
  let failure = RENDER_FAILED_LINE;
  let toolChoice = "auto";
  let retried = false;

  try {
    for (let call = 1; ; call += 1) {
      const stream = provider.stream({ system: systemPrompt, messages, tool: renderPdfTool, toolChoice, maxTokens });
      const { finish, toolStarted, textSent, textDropped } = await forward(stream, emit, {
        holdText: toolChoice === "auto",
        gateSummary: toolChoice === "none",
        onToolStart: (id) => {
          openTool = id;
        },
      });
      options.onUsage?.(finish.usage, provider.model, finish.detail);

      if (toolChoice === "none") {
        if (finish.stopReason === "other" && (textSent || toolStarted)) throw new Error(`stopped: ${finish.detail}`);
        for (const { id } of finish.toolCalls) await emit(toolResultEvent(id, RETRYING));
        openTool = null;
        if (textDropped) console.log("chat_summary_dropped", { stop: finish.detail });
        if (!textSent) for (const event of lineEvents(SUMMARY_FALLBACK_LINE)) await emit(event);
        return;
      }
      if (!toolStarted) {
        if (retried) return;
        if (finish.stopReason === "end") {
          for (const event of lineEvents(NOT_A_PDF_LINE)) await emit(event);
          return;
        }
        throw new Error(`stopped: ${finish.detail}`);
      }
      if (finish.stopReason === "other") failure = DOCUMENT_TOO_LONG_LINE;
      if (finish.stopReason !== "tool") return;

      const render = finish.toolCalls.find((c) => c.name === renderPdfTool.name);
      const result = render && (await renderCall(render, env));
      if (result?.kind === "refused") console.log("chat_refused", { message: result.error });
      const outcome = renderOutcome(render, result, retryOnRefusal, retried);
      for (const { id } of finish.toolCalls) {
        await emit(toolResultEvent(id, (id === render?.id && outcome.shown) || RETRYING));
      }

      if (outcome.shown) openTool = null;
      if (outcome.next === "end") return;
      if (outcome.next === "fail") {
        failure = outcome.failure;
        publicErrorMessage(new Error(result?.error ?? "no render_pdf call"), options.onError);
        return;
      }

      const modelText = result.ok ? summary(outcome.shown) : result.error;
      const results = finish.toolCalls.map(({ id }) =>
        id === render.id
          ? { id, content: modelText, isError: !result.ok }
          : { id, content: ONLY_ONE_DOCUMENT, isError: true },
      );
      messages.push(finish.assistantTurn, ...provider.toolResultTurn(results));
      if (call === maxCalls) throw new Error("too many tool calls");
      if (outcome.next === "retry") retried = true;
      else toolChoice = "none";
    }
  } catch (error) {
    if (openTool === null) throw error;
    publicErrorMessage(error, options.onError);
  } finally {
    if (openTool !== null) {
      await emit(toolResultEvent(openTool, JSON.stringify({ error: failure }))).catch(() => {});
    }
  }
}

/** The history with `prefix` before the last user message's text. */
function withPrefix(messages, prefix) {
  if (!prefix) return messages;
  const last = messages.findLastIndex((m) => m.role === "user");
  return messages.map((m, i) => (i === last ? { ...m, content: `${prefix}\n\n${m.content}` } : m));
}

async function run(body, env, options, emit) {
  const provider = options.createProvider(env);
  const messages = provider.toMessages(withPrefix(body.messages, options.prefix));
  const loop = options.onlyPdf ? runOnlyPdf : runChat;
  await loop(provider, messages, env, options, emit);
}

/**
 * Answers POST /api/chat: runs the model's tool loop for an AG-UI request body and streams the
 * result as AG-UI Server-Sent Events.
 *
 * With `onlyPdf`, a first call that starts no tool gives NOT_A_PDF_LINE and a turn runs one
 * render_pdf. A refusal then ends with its reason, or with `retryOnRefusal` allows the model one
 * more attempt, and no started tool ends without a result. A summary call that yields no text
 * gives SUMMARY_FALLBACK_LINE, as does one whose text does not start with `root =`, which the page
 * cannot draw; that text is never sent. `prefix` goes before the last user
 * message. With `publicErrors`, RUN_ERROR messages hold no provider text.
 */
export function handleChat(body, env, options = {}) {
  const resolved = {
    createProvider: createProviderFromEnv,
    onlyPdf: false,
    maxCalls: MAX_CALLS,
    maxTokens: MAX_TOKENS,
    publicErrors: false,
    ...options,
  };
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const emit = (event) => writer.write(encoder.encode(frame(event)));

  (async () => {
    try {
      await run(body, env, resolved, emit);
    } catch (error) {
      const message = resolved.publicErrors
        ? publicErrorMessage(error, resolved.onError)
        : (error?.message ?? String(error));
      await emit({ type: "RUN_ERROR", message }).catch(() => {});
    } finally {
      await writer.close().catch(() => {});
    }
  })();

  return new Response(readable, { headers: streamHeaders });
}
