import { handleChat, lineStream, errorStream, publicErrorMessage } from "../chat.js";
import { DAILY_LIMIT_LINE, NOT_A_PDF_LINE, RATE_LIMIT_LINE } from "../config.js";
import { createProviderFromEnv, requiredKeys } from "../providers/index.js";
import { isPastedHtml } from "./pasted-html.js";
import { isDocumentRequest } from "./pre-check.js";
import { verifyTurnstile } from "./turnstile.js";

const MAX_INPUT_CHARS = 30000;
const HOSTED_MAX_TOKENS = 12000;
const HOSTED_MAX_CALLS = 3;
const PASTED_PREFIX =
  "The user wants this HTML rendered to a PDF. Call render_pdf with exactly this HTML. Change it only if the user asked for a change.";
const WRITTEN_PREFIX =
  "The user wants a PDF. Call render_pdf. If the user gave the document's content, use only that content: add no details, no placeholder values and no Sample mark. Only when the user gave no content to put in the document, write short sample content and print the word Sample at the top of the document.";
const REQUIRED_SETTINGS = ["BUDGET", "RATE_LIMITER", "REVECTO_API_URL", "TURNSTILE_SITE_KEY", "TURNSTILE_HOSTNAME"];

const json = (body, status) => Response.json(body, { status });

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
 * The env with its secrets as plain strings and the parsed daily limit, or null when a required
 * setting is missing or invalid.
 */
async function resolveEnv(env) {
  let keys;
  try {
    keys = requiredKeys(env.MODEL);
  } catch {
    return null;
  }
  if (REQUIRED_SETTINGS.some((name) => !env[name])) return null;
  const limit = dailyLimit(env.DAILY_REQUEST_LIMIT);
  if (limit === null) return null;

  const resolved = { ...env, DAILY_REQUEST_LIMIT: limit };
  for (const name of [...keys, "REVECTO_API_KEY", "TURNSTILE_SECRET"]) {
    resolved[name] = await readSecret(env[name]);
    if (!resolved[name]) return null;
  }
  return resolved;
}

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

const defaultBudget = (env) => env.BUDGET.get(env.BUDGET.idFromName("global"));

function logUsage(usage, model, stopReason) {
  console.log("chat_usage", { model, stopReason, ...usage });
}

async function handleHostedChat(request, env, deps) {
  const body = await readBody(request);
  const messages = Array.isArray(body?.messages) ? body.messages : [];
  const message = messages.filter((m) => m?.role === "user").at(-1);
  if (!message) return json({ error: "Send a message." }, 400);
  if (typeof message.content !== "string" || message.content.length > MAX_INPUT_CHARS) {
    return json({ error: "That message is too long. The limit is 30,000 characters." }, 400);
  }

  const remoteip = request.headers.get("CF-Connecting-IP");
  const verified = await verifyTurnstile(
    {
      token: request.headers.get("x-turnstile-token"),
      secret: env.TURNSTILE_SECRET,
      remoteip,
      hostname: env.TURNSTILE_HOSTNAME,
    },
    deps.fetch ?? fetch,
  );
  if (!verified) return json({ error: "Verification failed. Reload and try again." }, 403);

  const { success } = await env.RATE_LIMITER.limit({ key: remoteip ?? "unknown" });
  if (!success) return lineStream(RATE_LIMIT_LINE);

  const budget = (deps.getBudget ?? defaultBudget)(env);
  const { ok } = await budget.reserve(env.DAILY_REQUEST_LIMIT);
  if (!ok) return lineStream(DAILY_LIMIT_LINE);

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
 * The public deployment's request handler: the example's chat behind a bot check, a rate limit, a
 * daily budget, a pre-check and the PDF-only rule. It answers 503 when a setting is missing.
 */
export async function handleHosted(request, env, deps = {}) {
  const resolved = await resolveEnv(env);
  if (resolved === null) return json({ error: "The demo isn't available right now." }, 503);

  const base = (env.BASE_PATH ?? "").replace(/\/$/, "");
  const { pathname } = new URL(request.url);
  if (pathname === `${base}/api/config` && request.method === "GET") {
    return json({ turnstileSiteKey: resolved.TURNSTILE_SITE_KEY }, 200);
  }
  if (pathname !== `${base}/api/chat`) return json({ error: "not found" }, 404);
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
  return handleHostedChat(request, resolved, deps);
}
