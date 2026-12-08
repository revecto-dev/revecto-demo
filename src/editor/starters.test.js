import { describe, expect, it } from "vitest";
import invoiceHtml from "../../document-templates/invoice.html?raw";
import { STARTERS, starterFor, starterSearch } from "./starters.js";

const byId = (id) => STARTERS.find((starter) => starter.id === id);

describe("STARTERS", () => {
  it("lists the four gallery templates, then the six docs examples", () => {
    expect(STARTERS.map(({ id, engine }) => [id, engine])).toEqual([
      ["template:invoice", "forme"],
      ["template:receipt", "forme"],
      ["template:certificate", "chromium"],
      ["template:report", "chromium"],
      ["example:receipt", "forme"],
      ["example:report", "forme"],
      ["example:certificate", "chromium"],
      ["example:chart", "chromium"],
      ["example:letter", "chromium"],
      ["example:multilingual", "chromium"],
    ]);
  });

  it("gives a gallery template its HTML and the data the gallery sends for its sample", () => {
    const invoice = byId("template:invoice");

    expect(invoice.html).toBe(invoiceHtml);
    expect(invoice.data).toMatchObject({
      invoice_number: "INV-2026-0042",
      subtotal: "€3,240.00",
      tax_rate: "20%",
      tax: "€648.00",
      total: "€3,888.00",
    });
    expect(invoice.data.items[1]).toEqual({ description: "Hosting, 12 months", quantity: "12", unit_price: "€25.00", amount: "€300.00" });
  });

  it("carries each gallery template's render options", () => {
    expect(byId("template:invoice").options).toBeNull();
    expect(byId("template:receipt").options).toEqual({ paper_size: "A5" });
    expect(byId("template:certificate").options).toEqual({ landscape: true });
  });

  it("gives the examples empty data", () => {
    expect(byId("example:receipt").data).toEqual({});
    expect(byId("example:receipt").options).toEqual({ paper_size: "A5", tagged: false });
  });
});

describe("starterFor", () => {
  it.each([
    ["?template=invoice", "template:invoice"],
    ["?template=receipt", "template:receipt"],
    ["?template=certificate", "template:certificate"],
    ["?template=report", "template:report"],
  ])("loads %s", (search, id) => {
    expect(starterFor(search).id).toBe(id);
  });

  it.each([[""], ["?template=chart"], ["?template=example:receipt"]])("falls back to the invoice for %j", (search) => {
    expect(starterFor(search).id).toBe("template:invoice");
  });
});

describe("starterFor with ?starter=", () => {
  it.each([
    ["?starter=example:chart", "example:chart"],
    ["?starter=example%3Areceipt", "example:receipt"],
    ["?starter=template:report&template=invoice", "template:report"],
    ["?starter=nope&template=receipt", "template:receipt"],
  ])("loads %s", (search, id) => {
    expect(starterFor(search).id).toBe(id);
  });
});

describe("starterSearch", () => {
  it("names the starter and drops the gallery alias", () => {
    const href = starterSearch("https://demo.test/editor/?template=invoice#x", "example:chart");

    expect(starterFor(new URL(href).search).id).toBe("example:chart");
    expect(new URL(href).searchParams.has("template")).toBe(false);
    expect(new URL(href).hash).toBe("#x");
  });
});
