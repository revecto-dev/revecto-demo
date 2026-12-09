const NOTES = "<p><strong>Payment terms:</strong> 30 days. Thank you for your business.</p>";
const MONEY_EPSILON = 1e-6;

const eurFormat = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });
const groupedFormat = new Intl.NumberFormat("en-US");

const eur = (cents) => eurFormat.format(cents / 100);
const toCents = (value) => Math.round(value * 100);
const sum = (values) => values.reduce((total, value) => total + value, 0);

/** Whether `value` is an object and not null or an array. */
export const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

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

/** Each template: its engine, render options, fields in check order, and how its `data` is built. */
export const TEMPLATES = {
  invoice: {
    engine: "forme",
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
    fields: { recipient: text(60), title: text(80), date: text(30), issuer: text(60) },
    data: (fields) => fields,
  },
  report: {
    engine: "chromium",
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

/** The setting holding a template's Revecto id, such as `TEMPLATE_INVOICE_ID`. */
export const templateSetting = (id) => `TEMPLATE_${id.toUpperCase()}_ID`;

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
