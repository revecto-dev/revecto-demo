import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FORME_REFUSED_LINE, RENDER_FAILED_LINE, RENDER_TOO_LARGE_LINE } from "./config.js";
import { renderRequest } from "./template-data.js";
import { handleTemplates } from "./templates.js";

const env = {
  REVECTO_API_URL: "http://revecto.test",
  REVECTO_API_KEY: "test-key",
  TEMPLATE_INVOICE_ID: "invoice-id",
  TEMPLATE_RECEIPT_ID: "receipt-id",
  TEMPLATE_CERTIFICATE_ID: "certificate-id",
  TEMPLATE_REPORT_ID: "report-id",
};

const SAMPLES = {
  invoice: {
    invoice_number: "INV-2026-0042",
    issue_date: "October 1, 2026",
    due_date: "October 31, 2026",
    customer_name: "Jane Doe",
    customer_address: "2 Market Square, Anytown",
    items: [
      { description: "Website redesign", quantity: 1, unit_price: 2400 },
      { description: "Hosting, 12 months", quantity: 12, unit_price: 25 },
      { description: "Support hours", quantity: 6, unit_price: 90 },
    ],
    tax_rate: 20,
  },
  receipt: {
    store_name: "Corner Café",
    date: "December 5, 2026",
    items: [
      { name: "Flat white", quantity: 2, price: 3.5 },
      { name: "Croissant", quantity: 1, price: 2.8 },
    ],
    payment_method: "Card",
  },
  certificate: { recipient: "Jane Doe", title: "Advanced PDF Automation", date: "December 5, 2026", issuer: "Revecto Academy" },
  report: {
    title: "Quarterly sales",
    period: "Q4 2026",
    rows: [
      { label: "Paris", value: 120000 },
      { label: "Berlin", value: 95000 },
      { label: "Madrid", value: 70000 },
      { label: "Milan", value: 64000 },
    ],
  },
};

const pdf = (headers = { "X-Render-Time-Ms": "42" }) => new Response("%PDF-1.7", { status: 200, headers });
const failure = (status, code) => Response.json(code ? { code, error: code } : { error: "x" }, { status });

function setup(upstream = async () => pdf()) {
  const fakes = {
    fetch: vi.fn(upstream),
    onError: vi.fn(),
    missingSetting: vi.fn((name) => Response.json({ stub: name }, { status: 599 })),
  };
  fakes.deps = { fetch: fakes.fetch, onError: fakes.onError, missingSetting: fakes.missingSetting };
  return fakes;
}

const post = (fakes, body, overrides = {}) =>
  handleTemplates(
    new Request("http://demo.test/templates/api/render", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { ...env, ...overrides },
    fakes.deps,
  );

const render = (template, fields = SAMPLES[template], fakes = setup()) => post(fakes, { template, fields });
const sentBody = (fakes) => JSON.parse(fakes.fetch.mock.calls[0][1].body);
const dataOf = async (template, fields) => {
  const fakes = setup();
  await render(template, fields, fakes);
  return sentBody(fakes).data;
};

const expectJson = async (response, status, body) => {
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual(body);
};
const expectInvalid = (response, key) => expectJson(response, 400, { error: `${key} is invalid.` });

let log;
beforeEach(() => {
  log = vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("computed data", () => {
  it("prices the sample invoice in integer cents", async () => {
    const data = await dataOf("invoice");

    expect(data.items).toEqual([
      { description: "Website redesign", quantity: "1", unit_price: "€2,400.00", amount: "€2,400.00" },
      { description: "Hosting, 12 months", quantity: "12", unit_price: "€25.00", amount: "€300.00" },
      { description: "Support hours", quantity: "6", unit_price: "€90.00", amount: "€540.00" },
    ]);
    expect(data).toMatchObject({
      invoice_number: "INV-2026-0042",
      subtotal: "€3,240.00",
      tax_rate: "20%",
      tax: "€648.00",
      total: "€3,888.00",
      notes: "<p><strong>Payment terms:</strong> 30 days. Thank you for your business.</p>",
    });
  });

  it("totals the sample receipt", async () => {
    const data = await dataOf("receipt");

    expect(data.items.map(({ name, quantity, amount }) => ({ name, quantity, amount }))).toEqual([
      { name: "Flat white", quantity: "2", amount: "€7.00" },
      { name: "Croissant", quantity: "1", amount: "€2.80" },
    ]);
    expect(data.total).toBe("€9.80");
    expect(data.payment_method).toBe("Card");
  });

  it("lays out the sample report chart and totals it", async () => {
    const data = await dataOf("report");

    expect(data.rows).toEqual([
      { label: "Paris", value: "120,000", x: 30, h: 200, y: 20, cx: 60, vy: 14 },
      { label: "Berlin", value: "95,000", x: 125, h: 158, y: 62, cx: 155, vy: 56 },
      { label: "Madrid", value: "70,000", x: 220, h: 117, y: 103, cx: 250, vy: 97 },
      { label: "Milan", value: "64,000", x: 315, h: 107, y: 113, cx: 345, vy: 107 },
    ]);
    expect(data.total).toBe("349,000");
  });

  it("draws zero-height bars when every value is 0", async () => {
    const data = await dataOf("report", { ...SAMPLES.report, rows: [{ label: "A", value: 0 }, { label: "B", value: 0 }] });

    expect(data.rows.map(({ h, y }) => [h, y])).toEqual([
      [0, 220],
      [0, 220],
    ]);
    expect(data.total).toBe("0");
  });

  it("passes the certificate fields through, trimmed", async () => {
    const data = await dataOf("certificate", { ...SAMPLES.certificate, recipient: "  Jane Doe  " });

    expect(data).toEqual(SAMPLES.certificate);
  });
});

describe("validation", () => {
  const withField = (template, name, value) => ({ ...SAMPLES[template], [name]: value });
  const withRow = (template, list, field, value) => {
    const fields = structuredClone(SAMPLES[template]);
    fields[list][0][field] = value;
    return fields;
  };

  it.each([
    ["invoice", "invoice_number", 30],
    ["invoice", "issue_date", 30],
    ["invoice", "due_date", 30],
    ["invoice", "customer_name", 80],
    ["invoice", "customer_address", 120],
    ["receipt", "store_name", 60],
    ["receipt", "date", 30],
    ["certificate", "recipient", 60],
    ["certificate", "title", 80],
    ["certificate", "date", 30],
    ["certificate", "issuer", 60],
    ["report", "title", 80],
    ["report", "period", 40],
  ])("caps %s %s at %i characters, empty or missing being invalid", async (template, name, max) => {
    await expectInvalid(await render(template, withField(template, name, "x".repeat(max + 1))), name);
    await expectInvalid(await render(template, withField(template, name, "   ")), name);
    await expectInvalid(await render(template, withField(template, name, undefined)), name);
    await expectInvalid(await render(template, withField(template, name, 7)), name);
    expect((await render(template, withField(template, name, ` ${"x".repeat(max)} `))).status).toBe(200);
  });

  it.each([
    ["invoice", "items", "description", 80],
    ["receipt", "items", "name", 60],
    ["report", "rows", "label", 30],
  ])("caps %s %s[].%s at %i characters", async (template, list, field, max) => {
    await expectInvalid(await render(template, withRow(template, list, field, "x".repeat(max + 1))), `${list}[0].${field}`);
    await expectInvalid(await render(template, withRow(template, list, field, "")), `${list}[0].${field}`);
    expect((await render(template, withRow(template, list, field, "x".repeat(max)))).status).toBe(200);
  });

  it.each([
    ["invoice", "items", "quantity", 1, 999],
    ["receipt", "items", "quantity", 1, 99],
    ["report", "rows", "value", 0, 1000000],
  ])("keeps %s %s[].%s an integer from %i to %i", async (template, list, field, min, max) => {
    const key = `${list}[0].${field}`;
    for (const bad of [min - 1, max + 1, 1.5, "2", null, Number.NaN]) {
      await expectInvalid(await render(template, withRow(template, list, field, bad)), key);
    }
    for (const good of [min, max]) {
      expect((await render(template, withRow(template, list, field, good))).status).toBe(200);
    }
  });

  it("refuses a quantity of 0 as items[0].quantity", async () => {
    await expectInvalid(await render("invoice", withRow("invoice", "items", "quantity", 0)), "items[0].quantity");
  });

  it.each([
    ["invoice", "unit_price", 100000],
    ["receipt", "price", 10000],
  ])("keeps %s items[].%s from 0 to %i with at most 2 decimals", async (template, field, max) => {
    const key = `items[0].${field}`;
    for (const bad of [-0.01, max + 0.01, 1.005, 0.001, "3", null]) {
      await expectInvalid(await render(template, withRow(template, "items", field, bad)), key);
    }
    for (const good of [0, 0.1, 19.99, 1.15, max]) {
      expect((await render(template, withRow(template, "items", field, good))).status).toBe(200);
    }
  });

  it("refuses a unit price with 3 decimals", async () => {
    await expectInvalid(await render("invoice", withRow("invoice", "items", "unit_price", 12.345)), "items[0].unit_price");
  });

  it("keeps tax_rate an integer from 0 to 50", async () => {
    for (const bad of [7.5, -1, 51, "20"]) {
      await expectInvalid(await render("invoice", withField("invoice", "tax_rate", bad)), "tax_rate");
    }
    expect((await render("invoice", withField("invoice", "tax_rate", 0))).status).toBe(200);
    expect((await render("invoice", withField("invoice", "tax_rate", 50))).status).toBe(200);
  });

  it("accepts only Card or Cash as the payment method", async () => {
    for (const bad of ["card", "Cheque", "", null]) {
      await expectInvalid(await render("receipt", withField("receipt", "payment_method", bad)), "payment_method");
    }
    expect((await render("receipt", withField("receipt", "payment_method", "Cash"))).status).toBe(200);
  });

  it.each([
    ["invoice", "items", 5, { description: "x", quantity: 1, unit_price: 1 }],
    ["receipt", "items", 5, { name: "x", quantity: 1, price: 1 }],
    ["report", "rows", 6, { label: "x", value: 1 }],
  ])("allows %s 1 to %s rows", async (template, list, max, row) => {
    const rows = (n) => Array.from({ length: n }, () => row);
    await expectInvalid(await render(template, withField(template, list, rows(0))), list);
    await expectInvalid(await render(template, withField(template, list, rows(max + 1))), list);
    await expectInvalid(await render(template, withField(template, list, row)), list);
    expect((await render(template, withField(template, list, rows(max)))).status).toBe(200);
  });

  it("refuses 6 invoice lines as items", async () => {
    const items = Array.from({ length: 6 }, () => SAMPLES.invoice.items[0]);

    await expectInvalid(await render("invoice", withField("invoice", "items", items)), "items");
  });

  it.each([[null], ["row"], [[1]]])("names a row that is not an object, %j, by its index", async (row) => {
    const items = [SAMPLES.invoice.items[0], row];

    await expectInvalid(await render("invoice", withField("invoice", "items", items)), "items[1]");
  });

  it("reports the first invalid field in the table's order", async () => {
    const fields = { ...SAMPLES.invoice, customer_name: "", tax_rate: 99, items: [{ description: "", quantity: 0 }] };

    await expectInvalid(await render("invoice", fields), "customer_name");
    await expectInvalid(await render("invoice", { ...fields, customer_name: "Jane" }), "items[0].description");
  });

  it("checks a list's length before its rows", async () => {
    const items = Array.from({ length: 6 }, () => ({ description: "" }));

    await expectInvalid(await render("invoice", withField("invoice", "items", items)), "items");
  });

  it("names a later row's field by its index", async () => {
    const fields = structuredClone(SAMPLES.report);
    fields.rows[2].value = -5;

    await expectInvalid(await render("report", fields), "rows[2].value");
  });

  it.each([["not json"], ["null"], ["[]"], ['"invoice"']])("answers invalid request for the body %s", async (body) => {
    const fakes = setup();

    await expectJson(await post(fakes, body), 400, { error: "invalid request" });
    expect(fakes.fetch).not.toHaveBeenCalled();
  });

  it.each([["menu"], ["toString"], [undefined], [1]])("refuses the template %j", async (template) => {
    await expectJson(await post(setup(), { template, fields: {} }), 400, { error: "template is invalid." });
  });

  it.each([[undefined], [null], [[]], ["x"]])("refuses fields %j", async (fields) => {
    await expectJson(await post(setup(), { template: "invoice", fields }), 400, { error: "fields is invalid." });
  });

  it("calls nothing for invalid fields", async () => {
    const fakes = setup();

    await render("invoice", withField("invoice", "tax_rate", 7.5), fakes);

    expect(fakes.fetch).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
});

describe("template ids", () => {
  it.each([[undefined], [""]])("answers a %j TEMPLATE_INVOICE_ID with missingSetting's response", async (value) => {
    const fakes = setup();

    const response = await post(fakes, { template: "invoice", fields: SAMPLES.invoice }, { TEMPLATE_INVOICE_ID: value });

    await expectJson(response, 599, { stub: "TEMPLATE_INVOICE_ID" });
    expect(fakes.missingSetting).toHaveBeenCalledWith("TEMPLATE_INVOICE_ID");
    expect(fakes.fetch).not.toHaveBeenCalled();
  });

  it("needs only the requested template's id", async () => {
    const response = await post(setup(), { template: "receipt", fields: SAMPLES.receipt }, { TEMPLATE_INVOICE_ID: undefined });

    expect(response.status).toBe(200);
  });
});

describe("the render call", () => {
  it.each([
    ["invoice", "invoice-id", "forme", undefined],
    ["receipt", "receipt-id", "forme", { paper_size: "A5" }],
    ["certificate", "certificate-id", "chromium", { landscape: true }],
    ["report", "report-id", "chromium", undefined],
  ])("renders %s as template %s with %s and options %j", async (template, id, engine, options) => {
    const fakes = setup();

    const response = await render(template, SAMPLES[template], fakes);

    const [url, init] = fakes.fetch.mock.calls[0];
    expect(url).toBe("http://revecto.test/v1/render");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ Authorization: "Bearer test-key", "Content-Type": "application/json" });
    const sent = sentBody(fakes);
    expect(sent.template_id).toBe(id);
    expect(sent.engine).toBe(engine);
    expect(sent.options).toEqual(options);
    expect("options" in sent).toBe(options !== undefined);

    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.filename).toBe(`${template}.pdf`);
    expect(body.pdf_base64).toBe(btoa("%PDF-1.7"));
    expect(body.render_ms).toBe(42);
    expect(body.request).toEqual({
      template_id: "$REVECTO_TEMPLATE_ID",
      engine,
      data: sent.data,
      ...(options && { options }),
    });
    expect("options" in body.request).toBe(options !== undefined);
  });

  it.each([[{}], [{ "X-Render-Time-Ms": "" }], [{ "X-Render-Time-Ms": "soon" }]])(
    "gives a null render time for the headers %j",
    async (headers) => {
      const response = await render("certificate", SAMPLES.certificate, setup(async () => pdf(headers)));

      expect((await response.json()).render_ms).toBeNull();
    },
  );

  it("logs one demo_render line per call", async () => {
    await render("report");

    expect(log.mock.calls).toEqual([
      ["demo_render", { demo: "templates", template: "report", engine: "chromium", status: 200, render_ms: 42 }],
    ]);
  });
});

describe("responses", () => {
  it("maps a Forme refusal to 422 without reporting it", async () => {
    const fakes = setup(async () => failure(422, "unsupported_document"));

    await expectJson(await render("invoice", SAMPLES.invoice, fakes), 422, { error: FORME_REFUSED_LINE });
    expect(fakes.onError).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith("demo_render", {
      demo: "templates",
      template: "invoice",
      engine: "forme",
      status: 422,
      render_ms: null,
    });
  });

  it.each([["render_deadline_exceeded"], ["engine_limit_exceeded"]])("maps a 422 %s to the too-large line", async (code) => {
    const fakes = setup(async () => failure(422, code));

    await expectJson(await render("report", SAMPLES.report, fakes), 422, { error: RENDER_TOO_LARGE_LINE });
    expect(fakes.onError).toHaveBeenCalledOnce();
    expect(fakes.onError.mock.calls[0][0].message).toContain("422");
  });

  it.each([
    ["a 500", () => failure(500, "conversion_failed")],
    ["a 429", () => failure(429)],
    ["a 422 with another code", () => failure(422, "other")],
    ["a 422 without JSON", () => new Response("nope", { status: 422 })],
    ["a 400", () => failure(400)],
  ])("maps %s to 502 and reports it with its status", async (_, upstream) => {
    const fakes = setup(async () => upstream());

    const response = await render("invoice", SAMPLES.invoice, fakes);

    await expectJson(response, 502, { error: RENDER_FAILED_LINE });
    expect(fakes.onError).toHaveBeenCalledOnce();
    const [error] = fakes.onError.mock.calls[0];
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain(String(upstream().status));
    expect(log).toHaveBeenCalledWith("demo_render", expect.objectContaining({ status: 502 }));
  });

  it("maps a fetch error to 502 and reports the error", async () => {
    const error = new Error("network down");
    const fakes = setup(async () => {
      throw error;
    });

    await expectJson(await render("receipt", SAMPLES.receipt, fakes), 502, { error: RENDER_FAILED_LINE });
    expect(fakes.onError).toHaveBeenCalledWith(error);
    expect(log).toHaveBeenCalledWith("demo_render", {
      demo: "templates",
      template: "receipt",
      engine: "forme",
      status: 502,
      render_ms: null,
    });
  });
});

describe("renderRequest", () => {
  it("adds the receipt's A5 paper size", () => {
    const { body } = renderRequest("receipt", "receipt-uuid", SAMPLES.receipt);

    expect(body.template_id).toBe("receipt-uuid");
    expect(body.engine).toBe("forme");
    expect(body.options).toEqual({ paper_size: "A5" });
    expect(body.data.total).toBe("€9.80");
  });

  it("adds the certificate's landscape option", () => {
    const { body } = renderRequest("certificate", "certificate-uuid", SAMPLES.certificate);

    expect(body).toEqual({ template_id: "certificate-uuid", data: SAMPLES.certificate, engine: "chromium", options: { landscape: true } });
  });

  it("sends no options for the invoice", () => {
    const { body } = renderRequest("invoice", "invoice-uuid", SAMPLES.invoice);

    expect(body).not.toHaveProperty("options");
    expect(Object.keys(body)).toEqual(["template_id", "data", "engine"]);
  });

  it("names the first invalid field", () => {
    expect(renderRequest("invoice", "invoice-uuid", { ...SAMPLES.invoice, tax_rate: 51 })).toEqual({ invalid: "tax_rate" });
  });

  it("throws on an unknown template", () => {
    expect(() => renderRequest("poster", "poster-uuid", {})).toThrow("unknown template: poster");
  });
});
