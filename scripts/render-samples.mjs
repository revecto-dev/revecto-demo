import { mkdirSync, writeFileSync } from "node:fs";
import { TEMPLATES, requestFields } from "../src/templates/forms.js";
import { renderRequest } from "../worker/templates.js";

const apiUrl = process.env.REVECTO_API_URL || "https://api.eu.revecto.dev";
const settingOf = (id) => `TEMPLATE_${id.toUpperCase()}_ID`;

const missing = ["REVECTO_API_KEY", ...TEMPLATES.map(({ id }) => settingOf(id))].find((name) => !process.env[name]);
if (missing) {
  console.error(`${missing} is not set.`);
  process.exit(1);
}

const out = new URL("../public/samples/", import.meta.url);
mkdirSync(out, { recursive: true });

for (const template of TEMPLATES) {
  const { invalid, body } = renderRequest(template.id, process.env[settingOf(template.id)], requestFields(template, template.sample));
  if (invalid) {
    console.error(`${template.id}: ${invalid} is invalid.`);
    process.exit(1);
  }
  const response = await fetch(`${apiUrl}/v1/render`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.REVECTO_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status !== 200) {
    console.error(`${template.id}: /v1/render answered ${response.status}\n${await response.text()}`);
    process.exit(1);
  }
  writeFileSync(new URL(`${template.id}.pdf`, out), new Uint8Array(await response.arrayBuffer()));
  console.log(`public/samples/${template.id}.pdf`);
}
