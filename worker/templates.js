import { FORME_REFUSED_LINE, RENDER_FAILED_LINE, RENDER_TOO_LARGE_LINE } from "./config.js";
import { toBase64 } from "./render-pdf.js";

const NOTES = "<p><strong>Payment terms:</strong> 30 days. Thank you for your business.</p>";
const TOO_LARGE_CODES = new Set(["render_deadline_exceeded", "engine_limit_exceeded"]);
const MONEY_EPSILON = 1e-6;

const eurFormat = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });
const groupedFormat = new Intl.NumberFormat("en-US");

const eur = (cents) => eurFormat.format(cents / 100);
const toCents = (value) => Math.round(value * 100);
const sum = (values) => values.reduce((total, value) => total + value, 0);
const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

const text = (max) => ({ kind: "text", max });
const integer = (min, max) => ({ kind: "number", min, max, integer: true });
const money = (max) => ({ kind: "number", min: 0, max, money: true });
const choice = (...values) => ({ kind: "choice", values });
const list = (min, max, row) => ({ kind: "list", min, max, row });

function invoiceData(fields) {
  const items = fields.items.map((item) => {
    const unitCents = toCents(item.unit_price);
    const amountCents = item.quantity * unitCents;
    return { item: { ...item, quantity: String(item.quantity), unit_price: eur(unitCents), amount: eur(amountCents) }, amountCents };
  });
  const subtotal = sum(items.map(({ amountCents }) => amountCents));
  const tax = Math.round((subtotal * fields.tax_rate) / 100);
  return {
    ...fields,
    items: items.map(({ item }) => item),
    subtotal: eur(subtotal),
    tax_rate: `${fields.tax_rate}%`,
    tax: eur(tax),
    total: eur(subtotal + tax),
    notes: NOTES,
  };
}

function receiptData(fields) {
  const items = fields.items.map((item) => ({ item, amountCents: item.quantity * toCents(item.price) }));
  return {
    ...fields,
    items: items.map(({ item, amountCents }) => ({ ...item, quantity: String(item.quantity), amount: eur(amountCents) })),
    total: eur(sum(items.map(({ amountCents }) => amountCents))),
  };
}

/** The chart geometry of each row in a 600 × 260 viewBox: bars 60 wide, 95 apart, up to 200 tall on a baseline at y 220. */
function reportData(fields) {
  const max = Math.max(...fields.rows.map(({ value }) => value)) || 1;
  const rows = fields.rows.map(({ label, value }, i) => {
    const x = 30 + i * 95;
    const h = Math.round((200 * value) / max);
    const y = 220 - h;
    return { label, value: groupedFormat.format(value), x, y, h, cx: x + 30, vy: y - 6 };
  });
  return { ...fields, rows, total: groupedFormat.format(sum(fields.rows.map(({ value }) => value))) };
}

/** Each template: its engine, render options, id setting, fields in check order, and how its `data` is built. */
const TEMPLATES = {
  invoice: {
    engine: "forme",
    setting: "TEMPLATE_INVOICE_ID",
    fields: {
      invoice_number: text(30),
      issue_date: text(30),
      due_date: text(30),
      customer_name: text(80),
      customer_address: text(120),
      items: list(1, 5, { description: text(80), quantity: integer(1, 999), unit_price: money(100000) }),
      tax_rate: integer(0, 50),
    },
    data: invoiceData,
  },
  receipt: {
    engine: "forme",
    options: { paper_size: "A5" },
    setting: "TEMPLATE_RECEIPT_ID",
    fields: {
      store_name: text(60),
      date: text(30),
      items: list(1, 5, { name: text(60), quantity: integer(1, 99), price: money(10000) }),
      payment_method: choice("Card", "Cash"),
    },
    data: receiptData,
  },
  certificate: {
    engine: "chromium",
    options: { landscape: true },
    setting: "TEMPLATE_CERTIFICATE_ID",
    fields: { recipient: text(60), title: text(80), date: text(30), issuer: text(60) },
    data: (fields) => fields,
  },
  report: {
    engine: "chromium",
    setting: "TEMPLATE_REPORT_ID",
    fields: { title: text(80), period: text(40), rows: list(1, 6, { label: text(30), value: integer(0, 1000000) }) },
    data: reportData,
  },
};

/** Checks one value against its spec: `{ value }` with strings trimmed, or `{ invalid }` naming the first bad key. */
function checkValue(spec, value, key) {
  const invalid = { invalid: key };
  switch (spec.kind) {
    case "text": {
      if (typeof value !== "string") return invalid;
      const trimmed = value.trim();
      return trimmed.length > 0 && trimmed.length <= spec.max ? { value: trimmed } : invalid;
    }
    case "number": {
      if (typeof value !== "number" || !Number.isFinite(value) || value < spec.min || value > spec.max) return invalid;
      if (spec.integer && !Number.isInteger(value)) return invalid;
      if (spec.money && Math.abs(value * 100 - toCents(value)) > MONEY_EPSILON) return invalid;
      return { value };
    }
    case "choice":
      return spec.values.includes(value) ? { value } : invalid;
    case "list": {
      if (!Array.isArray(value) || value.length < spec.min || value.length > spec.max) return invalid;
      const rows = [];
      for (const [i, row] of value.entries()) {
        const rowKey = `${key}[${i}]`;
        if (!isPlainObject(row)) return { invalid: rowKey };
        const checked = checkFields(spec.row, row, `${rowKey}.`);
        if (checked.invalid) return checked;
        rows.push(checked.value);
      }
      return { value: rows };
    }
  }
}

function checkFields(specs, input, prefix = "") {
  const value = {};
  for (const [name, spec] of Object.entries(specs)) {
    const checked = checkValue(spec, Object.hasOwn(input, name) ? input[name] : undefined, `${prefix}${name}`);
    if (checked.invalid) return checked;
    value[name] = checked.value;
  }
  return { value };
}

/**
 * The `/v1/render` body for a template's fields: `{ body }` with `template_uuid` as `template_id`,
 * the built `data`, the engine and the template's options, or `{ invalid }` naming the first bad
 * field. Throws on an unknown template id.
 */
export function renderRequest(templateId, templateUuid, fields) {
  if (!Object.hasOwn(TEMPLATES, templateId)) throw new Error(`unknown template: ${templateId}`);
  const { engine, options, fields: specs, data: buildData } = TEMPLATES[templateId];
  const checked = checkFields(specs, fields);
  if (checked.invalid) return { invalid: checked.invalid };
  return { body: { template_id: templateUuid, data: buildData(checked.value), engine, ...(options && { options }) } };
}

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/** The X-Render-Time-Ms header as a number, or null when it is absent or not a number. */
function renderTime(header) {
  const ms = header?.trim() ? Number(header) : NaN;
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Serves `POST /templates/api/render`: validates `{ template, fields }`, builds the template's `data`,
 * renders it through Revecto's `/v1/render` and answers with the PDF as base64 and the request it
 * sent. `env` holds `REVECTO_API_URL`, `REVECTO_API_KEY` as a string and the `TEMPLATE_<NAME>_ID`
 * values; `deps.missingSetting(name)` gives the response for a missing template id.
 */
export async function handleTemplates(request, env, deps) {
  const doFetch = deps.fetch ?? fetch;
  const onError = deps.onError ?? (() => {});

  const body = await readBody(request);
  if (!isPlainObject(body)) return Response.json({ error: "invalid request" }, { status: 400 });
  if (typeof body.template !== "string" || !Object.hasOwn(TEMPLATES, body.template)) {
    return Response.json({ error: "template is invalid." }, { status: 400 });
  }
  if (!isPlainObject(body.fields)) return Response.json({ error: "fields is invalid." }, { status: 400 });

  const template = body.template;
  const { engine, options, setting } = TEMPLATES[template];
  if (!env[setting]) return deps.missingSetting(setting);

  const { invalid, body: renderBody } = renderRequest(template, env[setting], body.fields);
  if (invalid) return Response.json({ error: `${invalid} is invalid.` }, { status: 400 });
  const { data } = renderBody;
  const withOptions = options ? { options } : {};

  const answer = (status, payload, renderMs) => {
    console.log("demo_render", { demo: "templates", template, engine, status, render_ms: renderMs });
    return Response.json(payload, { status });
  };

  let response;
  let bytes;
  try {
    response = await doFetch(`${env.REVECTO_API_URL}/v1/render`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.REVECTO_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(renderBody),
    });
    if (response.status === 200) bytes = new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    onError(error);
    return answer(502, { error: RENDER_FAILED_LINE }, null);
  }

  const renderMs = renderTime(response.headers.get("X-Render-Time-Ms"));
  if (response.status === 200) {
    return answer(
      200,
      {
        pdf_base64: toBase64(bytes),
        filename: `${template}.pdf`,
        render_ms: renderMs,
        request: { template_id: "$REVECTO_TEMPLATE_ID", engine, data, ...withOptions },
      },
      renderMs,
    );
  }

  const code = response.status === 422 ? (await response.json().catch(() => null))?.code : undefined;
  if (code === "unsupported_document") return answer(422, { error: FORME_REFUSED_LINE }, renderMs);
  onError(new Error(`Revecto /v1/render answered ${response.status}`));
  if (TOO_LARGE_CODES.has(code)) return answer(422, { error: RENDER_TOO_LARGE_LINE }, renderMs);
  return answer(502, { error: RENDER_FAILED_LINE }, renderMs);
}
