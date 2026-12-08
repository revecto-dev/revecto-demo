import certificate from "../../document-templates/certificate.html?raw";
import invoice from "../../document-templates/invoice.html?raw";
import receipt from "../../document-templates/receipt.html?raw";
import report from "../../document-templates/report.html?raw";
import { renderRequest } from "../../worker/templates.js";
import { TEMPLATES, requestFields } from "../templates/forms.js";
import { EXAMPLES } from "./examples.js";

const TEMPLATE_HTML = { invoice, receipt, certificate, report };

/**
 * A gallery template as a starter: its HTML, and as sample data the `data` the gallery's Worker
 * builds from the template's sample form values, with the engine and options it renders with.
 */
function templateStarter(template) {
  const { body } = renderRequest(template.id, "", requestFields(template, template.sample));
  return {
    id: `template:${template.id}`,
    group: "Gallery templates",
    label: template.name,
    name: template.id,
    html: TEMPLATE_HTML[template.id],
    data: body.data,
    engine: body.engine,
    options: body.options ?? null,
  };
}

/** The editor's starters, in menu order: the four gallery templates, then the docs examples. */
export const STARTERS = [
  ...TEMPLATES.map(templateStarter),
  ...EXAMPLES.map(({ name, label, engine, options, html }) => ({
    id: `example:${name}`,
    group: "Examples",
    label,
    name,
    html,
    data: {},
    engine,
    options: options ?? null,
  })),
];

/**
 * The starter `?starter=<starter id>` names, else the gallery template `?template=<id>` names, else
 * the first one, the invoice.
 */
export function starterFor(search) {
  const params = new URLSearchParams(search);
  const ids = [params.get("starter"), `template:${params.get("template")}`];
  return ids.map((id) => STARTERS.find((starter) => starter.id === id)).find(Boolean) ?? STARTERS[0];
}

/** `href` naming the starter `id` in `?starter=`, without a `?template=`. */
export function starterSearch(href, id) {
  const url = new URL(href);
  url.searchParams.delete("template");
  url.searchParams.set("starter", id);
  return url.href;
}
