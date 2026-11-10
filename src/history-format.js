import { identityMessageFormat } from "@openuidev/react-headless";
import { summary, toolError } from "./tool-summary.js";

const strip = (messages) =>
  messages.map((m) => {
    if (m.role !== "tool") return m;
    const error = toolError(m.content);
    return { ...m, content: summary(m.content), ...(error === undefined ? {} : { error }) };
  });

/**
 * Chat history wire format: tool results are sent as their summaries, never as base64 PDFs,
 * and an `{ error }` result also carries `error`, which marks it failed for the model.
 */
export const historyFormat = {
  toApi: (messages) => identityMessageFormat.toApi(strip(messages)),
  fromApi: identityMessageFormat.fromApi,
};
