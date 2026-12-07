// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { openPdf } from "./pdf-document.js";
import { FirstPage } from "./PdfPreview.jsx";

vi.mock("./pdf-document.js", () => ({ openPdf: vi.fn() }));

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: false, status: 404 });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("FirstPage from a URL", () => {
  it("shows nothing when the file is missing and the fallback is null", async () => {
    const { container } = render(<FirstPage url="/samples/invoice.pdf" fallback={null} />);

    await waitFor(() => expect(container.querySelector("canvas")).toBeNull());
    expect(fetchMock).toHaveBeenCalledWith("/samples/invoice.pdf");
    expect(container.textContent).toBe("");
    expect(openPdf).not.toHaveBeenCalled();
  });

  it("shows the default fallback when the file is missing", async () => {
    const { container } = render(<FirstPage url="/samples/invoice.pdf" />);

    await screen.findByText("Preview unavailable");
    expect(container.querySelector("canvas")).toBeNull();
  });
});
