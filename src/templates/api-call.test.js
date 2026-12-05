import { describe, expect, it } from "vitest";
import { apiCallCommand } from "./api-call.js";

const request = (engine, data, options) => ({
  template_id: "$REVECTO_TEMPLATE_ID",
  engine,
  data,
  ...(options && { options }),
});

describe("apiCallCommand", () => {
  it("writes the docs' jq and curl pipeline for the template", () => {
    expect(apiCallCommand("invoice", request("forme", { total: "€3,888.00" }))).toBe(
      [
        `jq -n --arg template_id "$REVECTO_TEMPLATE_ID" --argjson data '{`,
        `  "total": "€3,888.00"`,
        `}' \\`,
        `  '{ template_id: $template_id, engine: "forme", data: $data }' \\`,
        "  | curl https://api.eu.revecto.dev/v1/render \\",
        '    -H "Authorization: Bearer $REVECTO_API_KEY" \\',
        '    -H "Content-Type: application/json" \\',
        "    --data-binary @- \\",
        "    --fail-with-body \\",
        "    -o invoice.pdf",
      ].join("\n"),
    );
  });

  it("writes every ' in the data as '\\''", () => {
    const command = apiCallCommand("certificate", request("chromium", { recipient: "Jane O'Neil", title: "'x'" }));

    expect(command).toContain(`"recipient": "Jane O'\\''Neil"`);
    expect(command).toContain(`"title": "'\\''x'\\''"`);
  });

  it.each([
    ["receipt", "forme", { paper_size: "A5" }, ', options: {"paper_size":"A5"}'],
    ["certificate", "chromium", { landscape: true }, ', options: {"landscape":true}'],
  ])("adds the %s options", (template, engine, options, expected) => {
    const command = apiCallCommand(template, request(engine, {}, options));

    expect(command).toContain(`data: $data${expected} }'`);
    expect(command).toContain(`-o ${template}.pdf`);
  });

  it.each([
    ["invoice", "forme"],
    ["report", "chromium"],
  ])("leaves options out for the %s", (template, engine) => {
    const command = apiCallCommand(template, request(engine, {}));

    expect(command).not.toContain("options");
    expect(command).toContain(`engine: "${engine}", data: $data }'`);
  });
});
