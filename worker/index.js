import { errorStream, handleChat } from "./chat.js";
import { requiredKeys } from "./providers/index.js";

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

/** Serves POST /openui-chat/api/chat: the model chat as an AG-UI event stream. */
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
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
