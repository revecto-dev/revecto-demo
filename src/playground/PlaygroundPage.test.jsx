// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { verifiedFetch } from "../verified-fetch.js";
import { PlaygroundPage } from "./PlaygroundPage.jsx";

const rendered = vi.hoisted(() => ({ pdfPages: [], pdfPreview: [] }));

vi.mock("./code-editor.jsx", () => ({
  CodeEditor: ({ value, onChange, onSubmit }) => (
    <>
      <textarea aria-label="HTML" value={value} onChange={(event) => onChange(event.target.value)} />
      <button type="button" onClick={() => onSubmit()}>
        Mod-Enter
      </button>
    </>
  ),
}));
vi.mock("../verified-fetch.js", () => ({ verifiedFetch: vi.fn() }));
vi.mock("../PdfPages.jsx", () => ({
  PdfPages: (props) => {
    rendered.pdfPages.push(props);
    return <div data-testid="pdf-pages" />;
  },
}));
vi.mock("../PdfPreview.jsx", () => ({
  PdfPreview: (props) => {
    rendered.pdfPreview.push(props);
    return null;
  },
  FirstPage: () => null,
}));

const RESULT = { filename: "document.pdf", pdf_base64: "JVBERi0xLjc=", engine: "forme", render_ms: 42 };
const answer = (status, body) => ({ ok: status === 200, status, json: async () => body });
const sentBody = (call = 0) => JSON.parse(verifiedFetch.mock.calls[call][1].body);

beforeEach(() => {
  verifiedFetch.mockReset();
  rendered.pdfPages.length = 0;
  rendered.pdfPreview.length = 0;
});

afterEach(cleanup);

describe("PlaygroundPage", () => {
  it("edits the HTML in the editor and has no other textarea", () => {
    const { container } = render(<PlaygroundPage />);

    expect(screen.getByLabelText("HTML").tagName).toBe("TEXTAREA");
    expect(container.querySelectorAll("textarea")).toHaveLength(1);
  });

  it("sends the edited HTML when Render PDF is clicked", async () => {
    verifiedFetch.mockResolvedValue(answer(200, RESULT));
    render(<PlaygroundPage />);

    fireEvent.change(screen.getByLabelText("HTML"), { target: { value: "<p>Edited</p>" } });
    fireEvent.click(screen.getByRole("button", { name: "Render PDF" }));

    await waitFor(() => expect(verifiedFetch).toHaveBeenCalledTimes(1));
    expect(verifiedFetch.mock.calls[0][0]).toBe("/playground/api/render");
    expect(sentBody().html).toBe("<p>Edited</p>");
    await screen.findByRole("button", { name: "Render PDF" });
  });

  it("renders once on Mod-Enter while idle", async () => {
    verifiedFetch.mockResolvedValue(answer(200, RESULT));
    render(<PlaygroundPage />);

    fireEvent.click(screen.getByRole("button", { name: "Mod-Enter" }));

    await screen.findByRole("button", { name: "Download PDF" });
    expect(verifiedFetch).toHaveBeenCalledTimes(1);
  });

  it("ignores Mod-Enter while a render is in flight", async () => {
    verifiedFetch.mockReturnValue(new Promise(() => {}));
    render(<PlaygroundPage />);

    fireEvent.click(screen.getByRole("button", { name: "Mod-Enter" }));
    fireEvent.click(screen.getByRole("button", { name: "Mod-Enter" }));

    await screen.findByRole("button", { name: "Rendering…" });
    expect(verifiedFetch).toHaveBeenCalledTimes(1);
  });

  it("shows every page, the download button and the meta line for a 200 answer", async () => {
    verifiedFetch.mockResolvedValue(answer(200, RESULT));
    render(<PlaygroundPage />);

    fireEvent.click(screen.getByRole("button", { name: "Render PDF" }));

    await screen.findByTestId("pdf-pages");
    expect(rendered.pdfPages.at(-1)).toEqual({ pdfBase64: RESULT.pdf_base64 });
    expect(rendered.pdfPreview).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Download PDF" })).toBeTruthy();
    expect(screen.getByText("Forme · 42 ms")).toBeTruthy();
  });
});
