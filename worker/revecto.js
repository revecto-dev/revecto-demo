import { Buffer } from "node:buffer";
import { FORME_REFUSED_LINE, RENDER_FAILED_LINE, RENDER_TOO_LARGE_LINE } from "./config.js";

const TOO_LARGE_CODES = new Set(["render_deadline_exceeded", "engine_limit_exceeded"]);

/**
 * POSTs `body` as JSON to Revecto's `path` with `env.REVECTO_API_KEY`. Gives the response, the PDF
 * as a Buffer on a 200 (null otherwise) and the X-Render-Time-Ms header as a number (null when
 * absent or not a number). Throws when Revecto cannot be reached.
 */
export async function postRevecto(env, path, body, doFetch = fetch) {
  const response = await doFetch(`${env.REVECTO_API_URL}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.REVECTO_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const pdf = response.status === 200 ? Buffer.from(await response.arrayBuffer()) : null;
  const header = response.headers.get("X-Render-Time-Ms");
  const ms = header?.trim() ? Number(header) : NaN;
  return { response, pdf, renderMs: Number.isFinite(ms) ? ms : null };
}

/**
 * The `{ status, error, unsupported? }` a demo answers for a failed render: 422 with the
 * `unsupported` list for a Forme refusal, 422 for a document too large or too slow, else 502.
 * Every failure but a refusal goes to `onError`.
 */
export async function renderFailure(response, path, onError) {
  const failure = response.status === 422 ? await response.json().catch(() => null) : null;
  if (failure?.code === "unsupported_document") {
    const unsupported = Array.isArray(failure.unsupported) ? failure.unsupported : [];
    return { status: 422, error: FORME_REFUSED_LINE, unsupported };
  }
  onError?.(new Error(`Revecto ${path} answered ${response.status}`));
  if (TOO_LARGE_CODES.has(failure?.code)) return { status: 422, error: RENDER_TOO_LARGE_LINE };
  return { status: 502, error: RENDER_FAILED_LINE };
}
