const text = (name, label) => ({ name, label, type: "text" });
const number = (name, label) => ({ name, label, type: "number" });

/**
 * The gallery's templates as the page shows them: name, description, paper size, form fields in
 * order, and the sample values the form starts with. A list field holds rows of its own fields,
 * between `min` and `max`.
 */
export const TEMPLATES = [
  {
    id: "invoice",
    page: "A4",
    name: "Invoice",
    description: "A one-page invoice with line items, tax and totals.",
    fields: [
      text("invoice_number", "Invoice number"),
      text("issue_date", "Issue date"),
      text("due_date", "Due date"),
      text("customer_name", "Customer name"),
      text("customer_address", "Customer address"),
      {
        name: "items",
        label: "Line items",
        type: "list",
        min: 1,
        max: 5,
        fields: [text("description", "Description"), number("quantity", "Quantity"), number("unit_price", "Unit price (€)")],
      },
      number("tax_rate", "Tax rate (%)"),
    ],
    sample: {
      invoice_number: "INV-2026-0042",
      issue_date: "October 1, 2026",
      due_date: "October 31, 2026",
      customer_name: "Jane Doe",
      customer_address: "2 Market Square, Anytown",
      items: [
        { description: "Website redesign", quantity: "1", unit_price: "2400" },
        { description: "Hosting, 12 months", quantity: "12", unit_price: "25" },
        { description: "Support hours", quantity: "6", unit_price: "90" },
      ],
      tax_rate: "20",
    },
  },
  {
    id: "receipt",
    page: "A5",
    name: "Receipt",
    description: "A short A5 receipt.",
    fields: [
      text("store_name", "Store name"),
      text("date", "Date"),
      {
        name: "items",
        label: "Items",
        type: "list",
        min: 1,
        max: 5,
        fields: [text("name", "Item"), number("quantity", "Quantity"), number("price", "Price (€)")],
      },
      { name: "payment_method", label: "Payment method", type: "select", options: ["Card", "Cash"] },
    ],
    sample: {
      store_name: "Corner Café",
      date: "December 5, 2026",
      items: [
        { name: "Flat white", quantity: "2", price: "3.5" },
        { name: "Croissant", quantity: "1", price: "2.8" },
      ],
      payment_method: "Card",
    },
  },
  {
    id: "certificate",
    page: "A4 landscape",
    name: "Certificate",
    description: "A landscape certificate with a Google Fonts typeface.",
    fields: [text("recipient", "Recipient"), text("title", "Course or title"), text("date", "Date"), text("issuer", "Issued by")],
    sample: {
      recipient: "Jane Doe",
      title: "Advanced PDF Automation",
      date: "December 5, 2026",
      issuer: "Revecto Academy",
    },
  },
  {
    id: "report",
    page: "A4",
    name: "Report with chart",
    description: "A one-page report with a bar chart and a table.",
    fields: [
      text("title", "Report title"),
      text("period", "Period"),
      { name: "rows", label: "Rows", type: "list", min: 1, max: 6, fields: [text("label", "Label"), number("value", "Value")] },
    ],
    sample: {
      title: "Quarterly sales",
      period: "Q4 2026",
      rows: [
        { label: "Paris", value: "120000" },
        { label: "Berlin", value: "95000" },
        { label: "Madrid", value: "70000" },
        { label: "Milan", value: "64000" },
      ],
    },
  },
];

/** An empty row of a list field. */
export const emptyRow = (list) => Object.fromEntries(list.fields.map(({ name }) => [name, ""]));

const fieldValue = (field, value) => {
  if (field.type !== "number") return value;
  return value === "" ? null : Number(value);
};

/** The `fields` the server expects from the form's string values: a number input sends a number, or null when empty. */
export function requestFields(template, values) {
  return Object.fromEntries(
    template.fields.map((field) => [
      field.name,
      field.type === "list"
        ? values[field.name].map((row) => Object.fromEntries(field.fields.map((f) => [f.name, fieldValue(f, row[f.name])])))
        : fieldValue(field, values[field.name]),
    ]),
  );
}
