import { errorStream, handleChat } from "./chat.js";
import { handlePlayground } from "./playground.js";
import { requiredKeys } from "./providers/index.js";
import { handleTemplates } from "./templates.js";

const json = (body, status) => Response.json(body, { status });

/** The startup problem to show in the chat, if any: an unknown model or a missing key. */
function configProblem(env) {
  try {
    const missing = requiredKeys(env.MODEL).find((key) => !env[key]);
    return missing && `${missing} is not set`;
  } catch (error) {
    return error.message;
  }
}

async function readChatBody(request) {
  try {
    const body = await request.json();
    return Array.isArray(body?.messages) ? body : null;
  } catch {
    return null;
  }
}

const notSet = (name) => json({ error: `${name} is not set` }, 503);

/** Serves POST /templates/api/render: a saved Revecto template rendered with the visitor's fields. */
function serveTemplates(request, env) {
  if (request.method !== "POST") {
    return json({ error: "method not allowed" }, 405);
  }
  if (!env.REVECTO_API_KEY) {
    return notSet("REVECTO_API_KEY");
  }
  return handleTemplates(request, env, { missingSetting: notSet });
}

/** Serves POST /playground/api/render: the visitor's HTML converted with the engine they picked. */
function servePlayground(request, env) {
  if (request.method !== "POST") {
    return json({ error: "method not allowed" }, 405);
  }
  if (!env.REVECTO_API_KEY) {
    return notSet("REVECTO_API_KEY");
  }
  return handlePlayground(request, env);
}

/**
 * Serves POST /openui-chat/api/chat, the model chat as an AG-UI event stream,
 * POST /templates/api/render, the template gallery, and POST /playground/api/render, the HTML playground.
 */
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/templates/api/render") {
      return serveTemplates(request, env);
    }
    if (pathname === "/playground/api/render") {
      return servePlayground(request, env);
    }
    if (pathname !== "/openui-chat/api/chat") {
      return json({ error: "not found" }, 404);
    }
    if (request.method !== "POST") {
      return json({ error: "method not allowed" }, 405);
    }
    const body = await readChatBody(request);
    if (body === null) {
      return json({ error: "invalid request" }, 400);
    }
    const problem = configProblem(env);
    if (problem) {
      return errorStream(problem);
    }
    return handleChat(body, env);
  },
};
