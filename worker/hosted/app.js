import { handleChat, lineStream, errorStream, publicErrorMessage } from "../chat.js";
import { DAILY_LIMIT_LINE, NOT_A_PDF_LINE, RATE_LIMIT_LINE } from "../config.js";
import { createProviderFromEnv, requiredKeys } from "../providers/index.js";
import { handlePlayground } from "../playground.js";
import { handleTemplates } from "../templates.js";
import { DAILY_LIMIT_VARS, guard } from "./guard.js";
import { PAGE_PATHS, servePage } from "./markdown.js";
import { isPastedHtml } from "./pasted-html.js";
import { isDocumentRequest } from "./pre-check.js";
import { withSecurityHeaders } from "./security-headers.js";

const MAX_INPUT_CHARS = 30000;
const HOSTED_MAX_TOKENS = 12000;
const HOSTED_MAX_CALLS = 3;
const PASTED_PREFIX =
  "The user wants this HTML rendered to a PDF. Call render_pdf with exactly this HTML. Change it only if the user asked for a change.";
const WRITTEN_PREFIX =
  "The user wants a PDF. Call render_pdf. If the user gave the document's content, use only that content: add no details, no placeholder values and no Sample mark. Only when the user gave no content to put in the document, write short sample content and print the word Sample at the top of the document.";
const SHARED_SETTINGS = ["BUDGET", "RATE_LIMITER", "REVECTO_API_URL", "TURNSTILE_SITE_KEY", "TURNSTILE_HOSTNAME"];
const CHAT = "openui-chat";
const TEMPLATES = "templates";
const PLAYGROUND = "playground";

const json = (body, status) => Response.json(body, { status });

/** The 503 of a missing or invalid setting, logged with the demo it takes down and the setting. */
function unavailable(demo, setting) {
  console.error("demo_unavailable", { demo, setting });
  return json({ error: "The demo isn't available right now." }, 503);
}

/** A secret is a string, or a binding that gives it through `get()`; one that cannot be read is missing. */
async function readSecret(value) {
  if (typeof value?.get !== "function") return value;
  return value.get().catch(() => undefined);
}

function dailyLimit(value) {
  const limit = Number(value);
  return Number.isInteger(limit) && limit > 0 ? limit : null;
}

/**
 * The settings every route needs: `{ env }` with the Turnstile secret as a plain string, or
 * `{ missing }` naming the first missing one.
 */
async function resolveShared(env) {
  const missing = SHARED_SETTINGS.find((name) => !env[name]);
  if (missing) return { missing };
  const secret = await readSecret(env.TURNSTILE_SECRET);
  if (!secret) return { missing: "TURNSTILE_SECRET" };
  return { env: { ...env, TURNSTILE_SECRET: secret } };
}

/**
 * The chat's own settings: `{ env, limit }` with its secrets as plain strings and the parsed daily
 * limit, or `{ missing }` naming the first missing or invalid one. An unknown `MODEL` is missing.
 */
async function resolveChat(env) {
  let keys;
  try {
    keys = requiredKeys(env.MODEL);
  } catch {
    return { missing: "MODEL" };
  }
  const resolved = { ...env };
  for (const name of [...keys, "REVECTO_API_KEY"]) {
    resolved[name] = await readSecret(env[name]);
    if (!resolved[name]) return { missing: name };
  }
  const limitVar = DAILY_LIMIT_VARS[CHAT];
  const limit = dailyLimit(env[limitVar]);
  if (limit === null) return { missing: limitVar };
  return { env: resolved, limit };
}

function logUsage(usage, model, stopReason) {
  console.log("chat_usage", { model, stopReason, ...usage });
}

async function handleHostedChat(request, sharedEnv, deps) {
  const chat = await resolveChat(sharedEnv);
  if (chat.missing) return unavailable(CHAT, chat.missing);
  const { env } = chat;

  const body = await request.json().catch(() => null);
  const messages = Array.isArray(body?.messages) ? body.messages : [];
  const message = messages.filter((m) => m?.role === "user").at(-1);
  if (!message) return json({ error: "Send a message." }, 400);
  if (typeof message.content !== "string" || message.content.length > MAX_INPUT_CHARS) {
    return json({ error: "That message is too long. The limit is 30,000 characters." }, 400);
  }

  const guarded = await guard(request, env, CHAT, chat.limit, deps);
  if (guarded.response) return guarded.response;
  if (guarded.limited === "rate") return lineStream(RATE_LIMIT_LINE);
  if (guarded.limited === "daily") return lineStream(DAILY_LIMIT_LINE);

  const provider = (deps.createProvider ?? createProviderFromEnv)(env);
  try {
    if (!(await isDocumentRequest(provider, message.content))) return lineStream(NOT_A_PDF_LINE);
  } catch (error) {
    return errorStream(publicErrorMessage(error, deps.onError));
  }

  const pasted = isPastedHtml(message.content);
  return handleChat({ ...body, messages: [message] }, env, {
    createProvider: () => provider,
    onlyPdf: true,
    prefix: pasted ? PASTED_PREFIX : WRITTEN_PREFIX,
    retryOnRefusal: !pasted,
    maxCalls: HOSTED_MAX_CALLS,
    maxTokens: HOSTED_MAX_TOKENS,
    publicErrors: true,
    onError: deps.onError,
    onUsage: logUsage,
  });
}

/**
 * The settings of a demo that calls Revecto directly: `{ env, limit }` with `REVECTO_API_KEY` as a
 * plain string and the demo's parsed daily limit, or `{ missing }` naming the first missing or
 * invalid one.
 */
async function resolveRenderDemo(env, demo) {
  const key = await readSecret(env.REVECTO_API_KEY);
  if (!key) return { missing: "REVECTO_API_KEY" };
  const limitVar = DAILY_LIMIT_VARS[demo];
  const limit = dailyLimit(env[limitVar]);
  if (limit === null) return { missing: limitVar };
  return { env: { ...env, REVECTO_API_KEY: key }, limit };
}

/**
 * Runs a render demo's settings check and guard, then `handle(request, env)` with the resolved env.
 * A refusal answers as JSON: 503 for a setting, the guard's own response, or 429 for a limit.
 */
async function serveRenderDemo(request, sharedEnv, deps, demo, handle) {
  const resolved = await resolveRenderDemo(sharedEnv, demo);
  if (resolved.missing) return unavailable(demo, resolved.missing);
  const { env } = resolved;

  const guarded = await guard(request, env, demo, resolved.limit, deps);
  if (guarded.response) return guarded.response;
  if (guarded.limited === "rate") return json({ error: RATE_LIMIT_LINE }, 429);
  if (guarded.limited === "daily") return json({ error: DAILY_LIMIT_LINE }, 429);

  return handle(request, env);
}

const handleHostedTemplates = (request, sharedEnv, deps) =>
  serveRenderDemo(request, sharedEnv, deps, TEMPLATES, (req, env) =>
    handleTemplates(req, env, {
      fetch: deps.fetch,
      onError: deps.onError,
      missingSetting: (name) => unavailable(TEMPLATES, name),
    }),
  );

const handleHostedPlayground = (request, sharedEnv, deps) =>
  serveRenderDemo(request, sharedEnv, deps, PLAYGROUND, (req, env) =>
    handlePlayground(req, env, { fetch: deps.fetch, onError: deps.onError }),
  );

async function route(request, env, deps) {
  const { pathname } = new URL(request.url);
  // The pages come before the shared settings: they need none of them and read no secret.
  if ((request.method === "GET" || request.method === "HEAD") && PAGE_PATHS.includes(pathname)) {
    if (!env.ASSETS) return json({ error: "not found" }, 404);
    return servePage(request, env.ASSETS);
  }

  const shared = await resolveShared(env);
  if (shared.missing) return unavailable("shared", shared.missing);

  if (pathname === "/api/config") {
    if (request.method !== "GET") return json({ error: "method not allowed" }, 405);
    return json({ turnstileSiteKey: shared.env.TURNSTILE_SITE_KEY }, 200);
  }
  if (pathname === `/${CHAT}/api/chat`) {
    if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
    return handleHostedChat(request, shared.env, deps);
  }
  if (pathname === `/${TEMPLATES}/api/render`) {
    if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
    return handleHostedTemplates(request, shared.env, deps);
  }
  if (pathname === `/${PLAYGROUND}/api/render`) {
    if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
    return handleHostedPlayground(request, shared.env, deps);
  }
  return json({ error: "not found" }, 404);
}

/**
 * The public deployment's request handler: the four pages as HTML or Markdown, `GET /api/config`,
 * the chat at `POST /openui-chat/api/chat`, the template gallery at `POST /templates/api/render`
 * and the HTML playground at `POST /playground/api/render`, behind a bot check, a rate limit, a
 * daily budget per demo, and for the chat a pre-check and the PDF-only rule. A missing shared
 * setting gives 503 on every route but the pages; a missing demo setting gives 503 on that demo's
 * route only. Every response it returns carries the security headers.
 */
export async function handleHosted(request, env, deps = {}) {
  return withSecurityHeaders(await route(request, env, deps));
}
