// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { verifiedFetch } from "../verified-fetch.js";
import { EditorPage } from "./EditorPage.jsx";
import { STARTERS } from "./starters.js";

const rendered = vi.hoisted(() => ({ pdfPages: [] }));
const SAMPLE = new Uint8Array([37, 80, 68, 70, 2]).buffer;
const RESULT = { pdf_base64: btoa("%PDF-1.7"), filename: "playground.pdf", engine: "forme", render_ms: 42, skipped: [] };

vi.mock("../verified-fetch.js", () => ({ verifiedFetch: vi.fn() }));
vi.mock("@/components/ui/code-editor", () => ({
  CodeEditor: ({ value, onChange, "aria-label": label }) => (
    <textarea aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />
  ),
}));
vi.mock("../PdfPages.jsx", () => ({
  PdfPages: (props) => {
    rendered.pdfPages.push(props);
    return <div data-testid="pdf-pages" />;
  },
}));

const answer = (status, body) => ({ ok: status === 200, status, json: async () => body });
const sentBody = (call = 0) => JSON.parse(verifiedFetch.mock.calls[call][1].body);
const open = (search) => {
  window.history.replaceState(null, "", `/editor/${search}`);
  return render(<EditorPage />);
};

beforeEach(() => {
  rendered.pdfPages.length = 0;
  verifiedFetch.mockReset();
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => SAMPLE })));
  vi.stubGlobal("matchMedia", (query) => ({ matches: true, media: query, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("EditorPage", () => {
  it.each(["invoice", "receipt", "certificate", "report"])("loads ?template=%s with its HTML, data and sample PDF", async (id) => {
    const starter = STARTERS.find((s) => s.id === `template:${id}`);
    open(`?template=${id}`);

    expect(screen.getByRole("textbox", { name: "Template HTML" }).value).toBe(starter.html);
    fireEvent.click(screen.getByRole("tab", { name: "Sample data JSON" }));
    expect(JSON.parse(screen.getByRole("textbox", { name: "Sample data JSON" }).value)).toEqual(starter.data);
    await screen.findByTestId("pdf-pages");
    expect(fetch).toHaveBeenCalledWith(`/samples/${id}.pdf`);
    expect(rendered.pdfPages.at(-1).data).toBe(SAMPLE);
    expect(verifiedFetch).not.toHaveBeenCalled();
  });

  it("renders the HTML with the data, engine and options through the editor API", async () => {
    verifiedFetch.mockResolvedValue(answer(200, RESULT));
    open("?template=receipt");

    fireEvent.change(screen.getByRole("textbox", { name: "Template HTML" }), { target: { value: "<p>{{store_name}}</p>" } });
    fireEvent.click(screen.getByRole("button", { name: "Render PDF" }));

    await waitFor(() => expect(verifiedFetch).toHaveBeenCalledTimes(1));
    expect(verifiedFetch.mock.calls[0][0]).toBe("/playground/api/render");
    expect(sentBody()).toEqual({
      html: "<p>{{store_name}}</p>",
      data: STARTERS.find((s) => s.id === "template:receipt").data,
      engine: "forme",
      options: { paper_size: "A5" },
    });
    await screen.findByText("Forme · 42 ms");
  });

  it("does not render while the data is not a JSON object", async () => {
    open("?template=invoice");

    fireEvent.click(screen.getByRole("tab", { name: "Sample data JSON" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Sample data JSON" }), { target: { value: "[1]" } });
    fireEvent.click(screen.getByRole("button", { name: "Render PDF" }));

    expect(screen.getByText("Invalid sample data")).toBeTruthy();
    expect(verifiedFetch).not.toHaveBeenCalled();
  });

  it("renders on Cmd+Enter", async () => {
    verifiedFetch.mockResolvedValue(answer(200, RESULT));
    open("");

    fireEvent.keyDown(screen.getByRole("textbox", { name: "Template HTML" }), { key: "Enter", metaKey: true });

    await waitFor(() => expect(verifiedFetch).toHaveBeenCalledTimes(1));
  });

  it("shows a refused render's reason", async () => {
    verifiedFetch.mockResolvedValue(answer(400, { error: "The filled template is limited to 512 KB." }));
    open("");

    fireEvent.click(screen.getByRole("button", { name: "Render PDF" }));

    expect(await screen.findByText("The filled template is limited to 512 KB.")).toBeTruthy();
  });

  it("keeps Auto-render off by default, and when on renders 1.5 s after the last edit", async () => {
    vi.useFakeTimers();
    verifiedFetch.mockResolvedValue(answer(200, RESULT));
    open("");
    const html = screen.getByRole("textbox", { name: "Template HTML" });

    fireEvent.change(html, { target: { value: "<p>a</p>" } });
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(verifiedFetch).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("switch"));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(verifiedFetch).toHaveBeenCalledTimes(1);

    fireEvent.change(html, { target: { value: "<p>ab</p>" } });
    await act(() => vi.advanceTimersByTimeAsync(1000));
    fireEvent.change(html, { target: { value: "<p>abc</p>" } });
    await act(() => vi.advanceTimersByTimeAsync(1499));
    expect(verifiedFetch).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(verifiedFetch).toHaveBeenCalledTimes(2);
    expect(sentBody(1).html).toBe("<p>abc</p>");
  });

  it("shows a PDF the viewer cannot open as unavailable, not as a failed render", async () => {
    open("?template=invoice");
    await screen.findByTestId("pdf-pages");

    act(() => rendered.pdfPages.at(-1).onError("Invalid PDF structure."));

    expect(await screen.findByText("Preview unavailable")).toBeTruthy();
    expect(screen.queryByText("Render failed")).toBeNull();
    expect(screen.queryByText("Invalid PDF structure.")).toBeNull();
  });

  it("keeps every starter in ?starter= and opens on it", async () => {
    open("?starter=example:chart");

    expect(screen.getByRole("textbox", { name: "Template HTML" }).value).toBe(STARTERS.find((s) => s.id === "example:chart").html);
    expect(screen.getByRole("switch")).toBeTruthy();
    await waitFor(() => expect(fetch).not.toHaveBeenCalled());
  });

  it("asks to confirm leaving once the template is edited", () => {
    const leave = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    open("?template=invoice");

    expect(leave()).toBe(false);
    fireEvent.change(screen.getByRole("textbox", { name: "Template HTML" }), { target: { value: "<p>mine</p>" } });
    expect(leave()).toBe(true);
  });

  it("offers to undo a starter that replaced edits", async () => {
    open("?template=invoice");
    const html = () => screen.getByRole("textbox", { name: "Template HTML" });
    fireEvent.change(html(), { target: { value: "<p>mine</p>" } });

    fireEvent.click(screen.getByRole("combobox", { name: "Starter" }));
    const option = await screen.findByRole("option", { name: "Receipt" });
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.pointerUp(option, { pointerType: "mouse" });
    fireEvent.mouseUp(option);
    fireEvent.click(option);
    await waitFor(() => expect(html().value).toBe(STARTERS.find((s) => s.id === "template:receipt").html));
    expect(window.location.search).toBe("?starter=template%3Areceipt");

    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => expect(html().value).toBe("<p>mine</p>"));
    expect(window.location.search).toBe("?template=invoice");
  });
});
