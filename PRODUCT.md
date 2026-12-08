# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Developers evaluating Revecto, an HTML-to-PDF API, who arrive from www.revecto.dev and marketing links. Before signing up, they want to see what the API produces from their own HTML, a template filled with data, or a prompt.

## Product Purpose

demo.revecto.dev lets a visitor try Revecto without an account, in three hands-on demos:

- **Prompt to PDF:** an AI model writes a document from a prompt, and Revecto renders it.
- **Template gallery:** fill in an invoice, receipt, certificate or report, and download the PDF.
- **Template editor:** edit a template's HTML and its sample JSON data, pick an engine and see the PDF.

Success is a visitor who tried a demo and goes on to get an API key at app.revecto.dev.

## Positioning

One HTTPS call turns HTML into a PDF, rendered with Chromium or Forme. Templates are HTML filled with JSON data through Mustache. The demos run the real public API (`api.eu.revecto.dev`), not a mock. Their source is public (`revecto-dev/revecto-demo`), and each demo links to a runnable example in `revecto-dev/revecto-examples`.

## Operating Context

- **No account:** demos run anonymously.
- **Turnstile:** every render request carries a token.
- **Limits:** a visitor gets 5 renders a minute per IP; each demo API gets 300 renders a day.
- **Results:** a visitor downloads the PDF or reads how it was made. The gallery shows the API call behind each render.
- **Hosting:** the demos run on Cloudflare Workers with static assets, deployed from a pinned commit of this repository.

## Capabilities and Constraints

- **Engines:** Chromium and Forme. Their behavior and limits are as documented in revecto-docs (`content/docs/`).
- **Rendering:**
  - The gallery renders saved templates through `/v1/render`.
  - The editor fills HTML with data in the demo Worker (Mustache 4.2.0, with the same semantics as Revecto's own, plus size and step budgets), then renders through `/v1/convert`.
  - The chat renders HTML written by the model.
- **Security:** a strict CSP allows no origin besides the site itself and `challenges.cloudflare.com`. Fonts, scripts and images are self-hosted. pdf.js runs with WebAssembly off.
- **Chat UI:** the chat's conversation UI is OpenUI's.
- **Undecided:** none recorded.

## Brand Commitments

- **Name and logo:** the Revecto name and logo (`src/revecto-logo.svg`).
- **Voice:** precise, technical, calm, like the revecto.dev site, docs and dashboard. Never salesy, never cute, no hype words.
- **Binding reference:** the demos belong to the same product as www.revecto.dev and app.revecto.dev. Those two surfaces and the dashboard's `@revecto/theme` tokens are the reference the owner made binding (2026-12-08).

## Evidence on Hand

- **Templates:** the four demo templates in `document-templates/` (invoice, receipt, certificate, report) and their sample data in `src/templates/forms.js`.
- **Sample PDFs:** rendered by the real API, in `public/samples/`.
- **Absent:** there are no customers, testimonials, benchmarks or usage numbers. None may be invented.

## Product Principles

- **Show the real output:** every demo puts a real PDF from the real API in front of the visitor as early as possible.
- **Same product, same look:** a visitor moving between revecto.dev, the demos and the dashboard should never wonder whether they changed products.
- **Open by default:** every demo shows how it was made (the API call, the source) so a developer can copy it.
- **Respect the limits:** interactions are designed around the per-minute and daily render limits, never against them.
