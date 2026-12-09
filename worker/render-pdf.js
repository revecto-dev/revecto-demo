import { ENGINE, REFUSAL_MAX_CHARS } from "./config.js";
import { postRevecto } from "./revecto.js";

const isText = (value) => typeof value === "string" && value.length > 0;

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
    const { response, pdf } = await postRevecto(env, "/v1/convert", { engine: ENGINE, html: input.html });
    if (!pdf) return await conversionFailure(response);
    return { ok: true, filename, bytes: pdf.length, pdf_base64: pdf.toString("base64") };
  } catch (error) {
    return { ok: false, kind: "other", error: error.message };
  }
}
