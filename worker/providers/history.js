/** Parses JSON, or undefined when it does not parse. */
export function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Ids of the AG-UI tool calls a provider can replay. A call without a tool message or with
 * unparsable arguments is left out together with its tool message, since a provider rejects a
 * tool result whose call is missing.
 */
export function replayableCallIds(messages) {
  const answered = new Set(messages.filter((m) => m.role === "tool").map((m) => m.toolCallId));
  const calls = messages.flatMap((m) => (m.role === "assistant" ? (m.toolCalls ?? []) : []));
  return new Set(
    calls.filter((c) => answered.has(c.id) && parseJson(c.function?.arguments) !== undefined).map((c) => c.id),
  );
}
