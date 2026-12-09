// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { verifiedFetch } from "../verified-fetch.js";
import { TEMPLATES } from "./forms.js";
import { TemplatesPage } from "./TemplatesPage.jsx";

const rendered = vi.hoisted(() => ({ firstPage: [], pdfPages: [] }));
const SAMPLE = new Uint8Array([37, 80, 68, 70, 1]).buffer;

vi.mock("@/hooks/use-media-query", () => ({ useMediaQuery: () => true }));
vi.mock("../verified-fetch.js", () => ({ verifiedFetch: vi.fn() }));
vi.mock("../PdfPages.jsx", () => ({
  PdfPages: (props) => {
    rendered.pdfPages.push(props);
    return <div data-testid="pdf-pages" />;
  },
}));
vi.mock("../PdfPreview.jsx", () => ({
  FirstPage: (props) => {
    rendered.firstPage.push(props);
    return <span data-testid="first-page" />;
  },
}));

beforeEach(() => {
  window.history.replaceState(null, "", "/templates/");
  rendered.firstPage.length = 0;
  rendered.pdfPages.length = 0;
  verifiedFetch.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, arrayBuffer: async () => SAMPLE })),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("TemplatesPage", () => {
  it("lists each template in the rail with its sample's first page", async () => {
    render(<TemplatesPage />);

    for (const { name } of TEMPLATES) {
      expect(screen.getByRole("tab", { name: new RegExp(name) }).querySelector("[data-testid='first-page']")).not.toBeNull();
    }
    await waitFor(() =>
      expect(rendered.firstPage.slice(-TEMPLATES.length)).toEqual(
        TEMPLATES.map(() => ({ data: SAMPLE, width: 56, fallback: null })),
      ),
    );
  });

  it("shows the selected template's sample PDF before any render", async () => {
    render(<TemplatesPage />);

    await screen.findByTestId("pdf-pages");
    expect(rendered.pdfPages.at(-1).data).toBe(SAMPLE);
    expect(screen.getByText("Showing the sample PDF")).toBeTruthy();
    expect(verifiedFetch).not.toHaveBeenCalled();
  });

  it("shows the line items as a table with every description in full", () => {
    render(<TemplatesPage />);

    const table = screen.getByRole("table");
    expect([...table.querySelectorAll("th")].map((th) => th.textContent)).toEqual([
      "Description",
      "Quantity",
      "Unit price (€)",
      "Remove",
    ]);
    expect(screen.getByLabelText("Description, row 2").value).toBe("Hosting, 12 months");
  });

  it("opens the selected template in the editor", () => {
    render(<TemplatesPage />);

    expect(screen.getByRole("link", { name: "Open in editor" }).getAttribute("href")).toBe("/editor/?template=invoice");
    fireEvent.click(screen.getByRole("tab", { name: /Receipt/ }));
    expect(screen.getByRole("link", { name: "Open in editor" }).getAttribute("href")).toBe("/editor/?template=receipt");
  });

  it("replaces the sample with the rendered PDF and offers the API call", async () => {
    verifiedFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        pdf_base64: btoa("%PDF-1.7"),
        filename: "invoice.pdf",
        render_ms: 42,
        request: { template_id: "$REVECTO_TEMPLATE_ID", engine: "forme", data: {} },
      }),
    });
    render(<TemplatesPage />);

    fireEvent.click(screen.getByRole("button", { name: "Create PDF" }));

    await screen.findByText("Created in 42 ms");
    expect(verifiedFetch.mock.calls[0][0]).toBe("/templates/api/render");
    expect(JSON.parse(verifiedFetch.mock.calls[0][1].body).template).toBe("invoice");
    await waitFor(() => expect(Array.from(new Uint8Array(rendered.pdfPages.at(-1).data))).toEqual([..."%PDF-1.7"].map((c) => c.charCodeAt(0))));
    expect(screen.getByText("Show the API call")).toBeTruthy();
  });

  it("keeps the selected template in ?template= and opens on it", () => {
    render(<TemplatesPage />);

    fireEvent.click(screen.getByRole("tab", { name: /Receipt/ }));
    expect(window.location.search).toBe("?template=receipt");
    cleanup();

    render(<TemplatesPage />);
    expect(screen.getByRole("tab", { name: /Receipt/ }).getAttribute("aria-selected")).toBe("true");
  });

  it("puts a removed row back in its place on Undo", async () => {
    render(<TemplatesPage />);

    fireEvent.click(screen.getByRole("button", { name: "Remove row 1" }));
    expect(screen.getByLabelText("Description, row 1").value).toBe("Hosting, 12 months");

    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getByLabelText("Description, row 2").value).toBe("Hosting, 12 months"));
    expect(screen.getByLabelText("Description, row 1").value).not.toBe("Hosting, 12 months");
  });

  it("asks to confirm leaving only once a value differs from the sample", () => {
    const leave = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    render(<TemplatesPage />);
    const field = screen.getByLabelText("Description, row 2");

    expect(leave()).toBe(false);
    fireEvent.change(field, { target: { value: "Hosting, 24 months" } });
    expect(leave()).toBe(true);
    fireEvent.change(field, { target: { value: "Hosting, 12 months" } });
    expect(leave()).toBe(false);
  });

  it("keeps another template's Create PDF free while one renders", async () => {
    let answer;
    verifiedFetch.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    render(<TemplatesPage />);

    fireEvent.click(screen.getByRole("button", { name: "Create PDF" }));
    await screen.findByText("Creating…");
    fireEvent.click(screen.getByRole("tab", { name: /Receipt/ }));

    const panel = screen.getByRole("tabpanel");
    expect(panel.textContent).toContain("Showing the sample PDF");
    expect(panel.textContent).not.toContain("Creating…");
    answer({ ok: false, json: async () => ({ error: "Try again." }) });
    await waitFor(() => expect(screen.queryByText("Creating…")).toBeNull());
  });
});
