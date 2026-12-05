import { BASE64_CHUNK_BYTES, ENGINE, REFUSAL_MAX_CHARS } from "./config.js";

const isText = (value) => typeof value === "string" && value.length > 0;

/** Base64-encodes bytes; chunks keep String.fromCharCode under the argument-count limit. */
export function toBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK_BYTES) {
    binary += String.fromCharCode(...bytes.subarray(i, i + BASE64_CHUNK_BYTES));
  }
  return btoa(binary);
}

/** The failure of a non-200 conversion: a 422 `unsupported_document` is a refusal listing what to change. */
async function conversionFailure(response) {
  const body = response.status === 422 ? await response.json().catch(() => null) : null;
  if (body?.code !== "unsupported_document") {
    return { ok: false, kind: "other", error: `Rendering failed (${response.status})` };
  }
  const unsupported = body.unsupported ?? [];
  const error = `Refused by the renderer. Unsupported: ${unsupported.join("; ")}`;
  return { ok: false, kind: "refused", unsupported, error: error.slice(0, REFUSAL_MAX_CHARS) };
}

/**
 * Runs the render_pdf tool: converts `html` through Revecto and returns
 * `{ ok: true, filename, bytes, pdf_base64 }` or `{ ok: false, kind, unsupported?, error }`, with
 * `kind` being `refused`, `invalid` for bad tool input or filename, or `other`. Never throws.
 */
export async function renderPdf(input, env) {
  if (!isText(input?.html) || !isText(input?.filename)) {
    return { ok: false, kind: "invalid", error: "invalid tool input" };
  }
  const filename = input.filename.split(/[\\/]/).pop();
  if (!filename.endsWith(".pdf") || filename === ".pdf") {
    return { ok: false, kind: "invalid", error: "filename must be a plain name ending in .pdf" };
  }

  try {
    const response = await fetch(`${env.REVECTO_API_URL}/v1/convert`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.REVECTO_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ engine: ENGINE, html: input.html }),
    });
    if (response.status !== 200) return await conversionFailure(response);
    const bytes = new Uint8Array(await response.arrayBuffer());
    return { ok: true, filename, bytes: bytes.length, pdf_base64: toBase64(bytes) };
  } catch (error) {
    return { ok: false, kind: "other", error: error.message };
  }
}
