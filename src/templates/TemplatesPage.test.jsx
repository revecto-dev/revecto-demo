// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { TEMPLATES } from "./forms.js";
import { TemplatesPage } from "./TemplatesPage.jsx";

const rendered = vi.hoisted(() => ({ firstPage: [] }));

vi.mock("../verified-fetch.js", () => ({ verifiedFetch: vi.fn() }));
vi.mock("../PdfPages.jsx", () => ({ PdfPages: () => null }));
vi.mock("../PdfPreview.jsx", () => ({
  PdfPreview: () => null,
  FirstPage: (props) => {
    rendered.firstPage.push(props);
    return <span data-testid="first-page" />;
  },
}));

beforeEach(() => {
  rendered.firstPage.length = 0;
});

afterEach(cleanup);

describe("TemplatesPage cards", () => {
  it("shows each template's sample first page", () => {
    render(<TemplatesPage />);

    for (const { name } of TEMPLATES) {
      const card = screen.getByRole("radio", { name: new RegExp(name) });
      expect(card.querySelector(".templates-card-thumb [data-testid='first-page']")).not.toBeNull();
    }
    expect(rendered.firstPage.slice(0, TEMPLATES.length)).toEqual(
      TEMPLATES.map(({ id }) => ({ url: `/samples/${id}.pdf`, width: 160, fallback: null })),
    );
  });
});
