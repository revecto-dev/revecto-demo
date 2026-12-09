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

const notSet = (name) => json({ error: `${name} is not set` }, 503);

/** The render routes: a saved template filled with the visitor's fields, and the visitor's HTML. */
const RENDER_ROUTES = {
  "/templates/api/render": (request, env) => handleTemplates(request, env, { missingSetting: notSet }),
  "/playground/api/render": (request, env) => handlePlayground(request, env),
};

/**
 * Serves POST /openui-chat/api/chat, the model chat as an AG-UI event stream,
 * POST /templates/api/render, the template gallery, and POST /playground/api/render, the HTML playground.
 */
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const render = RENDER_ROUTES[pathname];
    if (!render && pathname !== "/openui-chat/api/chat") {
      return json({ error: "not found" }, 404);
    }
    if (request.method !== "POST") {
      return json({ error: "method not allowed" }, 405);
    }
    if (render) {
      return env.REVECTO_API_KEY ? render(request, env) : notSet("REVECTO_API_KEY");
    }
    const body = await request.json().catch(() => null);
    if (!Array.isArray(body?.messages)) {
      return json({ error: "invalid request" }, 400);
    }
    const problem = configProblem(env);
    if (problem) {
      return errorStream(problem);
    }
    return handleChat(body, env);
  },
};
