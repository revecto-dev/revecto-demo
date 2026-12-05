import { FORME_REFUSED_LINE, RENDER_FAILED_LINE, RENDER_TOO_LARGE_LINE } from "./config.js";
import { toBase64 } from "./render-pdf.js";

const MAX_HTML_BYTES = 102400;
const ENGINES = new Set(["forme", "chromium"]);
const TOO_LARGE_CODES = new Set(["render_deadline_exceeded", "engine_limit_exceeded"]);

/** The render options a request may carry: those of the playground's examples. */
const OPTIONS = [
  { paper_size: "A5", tagged: false },
  { paper_size: "A4" },
  { landscape: true },
  { paper_size: "Letter", margin_top: "0.6in", margin_bottom: "0.6in" },
];

const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const json = (body, status) => Response.json(body, { status });
const invalid = (error) => json({ error }, 400);

/** Whether `value` has exactly the keys of `allowed`, each with the same primitive value. */
function sameOptions(value, allowed) {
  const keys = Object.keys(value);
  if (keys.length !== Object.keys(allowed).length) return false;
  return keys.every((key) => Object.hasOwn(allowed, key) && value[key] === allowed[key]);
}

const isKnownOptions = (value) => isPlainObject(value) && OPTIONS.some((allowed) => sameOptions(value, allowed));

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/** The first validation error of the body, or null. */
function validationError(body) {
  if (typeof body.html !== "string" || body.html.length === 0) return "html is invalid.";
  if (new TextEncoder().encode(body.html).length > MAX_HTML_BYTES) return "HTML is limited to 100 KB.";
  if (!ENGINES.has(body.engine)) return "engine is invalid.";
  if (Object.hasOwn(body, "options") && !isKnownOptions(body.options)) return "options is invalid.";
  return null;
}

/** The X-Render-Time-Ms header as a number, or null when it is absent or not a number. */
function renderTime(header) {
  const ms = header?.trim() ? Number(header) : NaN;
  return Number.isFinite(ms) ? ms : null;
}

/** The X-Skipped-Resources-Detail header's `<reason>=<url>` pairs, split on the first `=`; a token without one is dropped. */
function skippedResources(header) {
  if (!header) return [];
  return header
    .split(" ")
    .filter((token) => token.includes("="))
    .map((token) => {
      const at = token.indexOf("=");
      return { reason: token.slice(0, at), url: token.slice(at + 1) };
    });
}

/**
 * Serves `POST /playground/api/render`: validates `{ html, engine, options? }`, converts the HTML
 * through Revecto's `/v1/convert` and answers with the PDF as base64, the render time and the
 * skipped remote resources. `env` holds `REVECTO_API_URL` and `REVECTO_API_KEY` as plain strings.
 */
export async function handlePlayground(request, env, deps = {}) {
  const doFetch = deps.fetch ?? fetch;
  const onError = deps.onError ?? (() => {});

  const body = await readBody(request);
  if (!isPlainObject(body)) return invalid("invalid request");
  const error = validationError(body);
  if (error) return invalid(error);

  const { html, engine, options } = body;
  const answer = (status, payload, renderMs) => {
    console.log("demo_render", { demo: "playground", engine, status, render_ms: renderMs });
    return json(payload, status);
  };

  let response;
  let bytes;
  try {
    response = await doFetch(`${env.REVECTO_API_URL}/v1/convert`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.REVECTO_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ html, engine, ...(options && { options }) }),
    });
    if (response.status === 200) bytes = new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    onError(error);
    return answer(502, { error: RENDER_FAILED_LINE }, null);
  }

  const renderMs = renderTime(response.headers.get("X-Render-Time-Ms"));
  if (response.status === 200) {
    const skipped = skippedResources(response.headers.get("X-Skipped-Resources-Detail"));
    return answer(200, { pdf_base64: toBase64(bytes), filename: "playground.pdf", engine, render_ms: renderMs, skipped }, renderMs);
  }

  const failure = response.status === 422 ? await response.json().catch(() => null) : null;
  if (failure?.code === "unsupported_document") {
    const unsupported = Array.isArray(failure.unsupported) ? failure.unsupported : [];
    return answer(422, { error: FORME_REFUSED_LINE, unsupported }, renderMs);
  }
  onError(new Error(`Revecto /v1/convert answered ${response.status}`));
  if (TOO_LARGE_CODES.has(failure?.code)) return answer(422, { error: RENDER_TOO_LARGE_LINE }, renderMs);
  return answer(502, { error: RENDER_FAILED_LINE }, renderMs);
}
