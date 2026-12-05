const RENDER_URL = "https://api.eu.revecto.dev/v1/render";

/**
 * The shell command that sends `request` (the `request` echo of a gallery render) to Revecto: `jq`
 * builds the body and `curl` saves the PDF as `<template>.pdf`. The data sits in a single-quoted
 * argument, so each `'` in it closes the quote, adds an escaped quote and reopens it.
 */
export function apiCallCommand(template, request) {
  const data = JSON.stringify(request.data, null, 2).replaceAll("'", "'\\''");
  const options = request.options ? `, options: ${JSON.stringify(request.options)}` : "";
  return [
    `jq -n --arg template_id "$REVECTO_TEMPLATE_ID" --argjson data '${data}' \\`,
    `  '{ template_id: $template_id, engine: "${request.engine}", data: $data${options} }' \\`,
    `  | curl ${RENDER_URL} \\`,
    `    -H "Authorization: Bearer $REVECTO_API_KEY" \\`,
    `    -H "Content-Type: application/json" \\`,
    "    --data-binary @- \\",
    "    --fail-with-body \\",
    `    -o ${template}.pdf`,
  ].join("\n");
}
