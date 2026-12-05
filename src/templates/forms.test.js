import { describe, expect, it } from "vitest";
import { TEMPLATES, emptyRow, requestFields } from "./forms.js";

const byId = (id) => TEMPLATES.find((template) => template.id === id);

describe("requestFields", () => {
  it("sends number inputs as numbers and text as typed", () => {
    const invoice = byId("invoice");

    expect(requestFields(invoice, invoice.sample)).toEqual({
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
    });
  });

  it("sends an empty number input as null", () => {
    const receipt = byId("receipt");
    const values = { ...receipt.sample, items: [emptyRow(receipt.fields[2])] };

    expect(requestFields(receipt, values).items).toEqual([{ name: "", quantity: null, price: null }]);
  });

  it("keeps the select's value", () => {
    const receipt = byId("receipt");

    expect(requestFields(receipt, { ...receipt.sample, payment_method: "Cash" }).payment_method).toBe("Cash");
  });
});
