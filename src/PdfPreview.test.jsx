// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { openPdf } from "./pdf-document.js";
import { FirstPage } from "./PdfPreview.jsx";

vi.mock("./pdf-document.js", () => ({ openPdf: vi.fn() }));

const DATA = new Uint8Array([37, 80, 68, 70]).buffer;

afterEach(() => {
  cleanup();
  openPdf.mockReset();
});

const unreadable = () => openPdf.mockReturnValue({ promise: Promise.reject(new Error("Invalid PDF structure.")), destroy: vi.fn() });

describe("FirstPage", () => {
  it("shows a blank canvas and opens nothing until the bytes arrive", () => {
    const { container } = render(<FirstPage />);

    expect(container.querySelector("canvas")).not.toBeNull();
    expect(openPdf).not.toHaveBeenCalled();
  });

  it("opens a copy of the bytes", () => {
    unreadable();
    render(<FirstPage data={DATA} fallback={null} />);

    const [bytes] = openPdf.mock.calls[0];
    expect(bytes).toEqual(new Uint8Array(DATA));
    expect(bytes.buffer).not.toBe(DATA);
  });

  it("shows nothing when the PDF cannot be read and the fallback is null", async () => {
    unreadable();
    const { container } = render(<FirstPage data={DATA} fallback={null} />);

    await waitFor(() => expect(container.querySelector("canvas")).toBeNull());
    expect(container.textContent).toBe("");
  });

  it("shows the default fallback when the PDF cannot be read", async () => {
    unreadable();
    const { container } = render(<FirstPage data={DATA} />);

    await screen.findByText("Preview unavailable");
    expect(container.querySelector("canvas")).toBeNull();
  });
});
