import { RENDER_FAILED_LINE } from "./config.js";
import { postRevecto, renderFailure } from "./revecto.js";
import { TEMPLATES, isPlainObject, renderRequest, templateSetting } from "./template-data.js";

/**
 * Serves `POST /templates/api/render`: validates `{ template, fields }`, builds the template's `data`,
 * renders it through Revecto's `/v1/render` and answers with the PDF as base64 and the request it
 * sent. `env` holds `REVECTO_API_URL`, `REVECTO_API_KEY` as a string and the `TEMPLATE_<NAME>_ID`
 * values; `deps.missingSetting(name)` gives the response for a missing template id.
 */
export async function handleTemplates(request, env, deps) {
  const body = await request.json().catch(() => null);
  if (!isPlainObject(body)) return Response.json({ error: "invalid request" }, { status: 400 });
  if (typeof body.template !== "string" || !Object.hasOwn(TEMPLATES, body.template)) {
    return Response.json({ error: "template is invalid." }, { status: 400 });
  }
  if (!isPlainObject(body.fields)) return Response.json({ error: "fields is invalid." }, { status: 400 });

  const template = body.template;
  const setting = templateSetting(template);
  if (!env[setting]) return deps.missingSetting(setting);

  const { invalid, body: renderBody } = renderRequest(template, env[setting], body.fields);
  if (invalid) return Response.json({ error: `${invalid} is invalid.` }, { status: 400 });
  const { engine } = renderBody;

  const answer = (status, payload, renderMs) => {
    console.log("demo_render", { demo: "templates", template, engine, status, render_ms: renderMs });
    return Response.json(payload, { status });
  };

  let rendered;
  try {
    rendered = await postRevecto(env, "/v1/render", renderBody, deps.fetch, deps.now);
  } catch (error) {
    deps.onError?.(error);
    return answer(502, { error: RENDER_FAILED_LINE }, null);
  }

  const { response, pdf, renderMs } = rendered;
  if (pdf) {
    return answer(
      200,
      {
        pdf_base64: pdf.toString("base64"),
        filename: `${template}.pdf`,
        render_ms: renderMs,
        request: { ...renderBody, template_id: "$REVECTO_TEMPLATE_ID" },
      },
      renderMs,
    );
  }

  const { status, error } = await renderFailure(response, "/v1/render", deps.onError);
  return answer(status, { error }, renderMs);
}
