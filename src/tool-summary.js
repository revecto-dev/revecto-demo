/** `content` parsed as a JSON object or array, or null when it is anything else. */
export function parseObject(content) {
  try {
    const parsed = JSON.parse(content);
    return parsed !== null && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

/** The error text of a render_pdf `{ error }` result, or undefined for any other content. */
export function toolError(content) {
  const error = parseObject(content)?.error;
  return typeof error === "string" ? error : undefined;
}

/**
 * Reduces a render_pdf tool result to the text the model and the chat history keep:
 * `{ filename, bytes, pdf_base64 }` → `Saved <filename> (<bytes> bytes)`, `{ error }` → the
 * error text, anything else unchanged.
 */
export function summary(content) {
  const parsed = parseObject(content);
  if (typeof parsed?.filename === "string" && typeof parsed.pdf_base64 === "string") {
    return `Saved ${parsed.filename} (${parsed.bytes} bytes)`;
  }
  return toolError(content) ?? content;
}
