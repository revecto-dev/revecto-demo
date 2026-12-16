# revecto-demo

The Revecto demos, listed on a landing page at `/`. Runnable examples of each demo are in [revecto-dev/revecto-examples](https://github.com/revecto-dev/revecto-examples).

- Prompt to PDF, at `/openui-chat/`: the model answers with OpenUI generative UI; asked for a PDF, it calls its `render_pdf` tool and the chat shows the file with a first-page preview.
- Template gallery, at `/templates/`: renders a saved Revecto template with the fields you enter.
- Template editor, at `/editor/`: renders a template's HTML filled with your JSON data, with the engine you pick; `/playground/` redirects to it.

The Worker stores no prompts, HTML or PDFs. Each demo builds its API call in one file, and `worker/revecto.js` sends it:

- Prompt to PDF: `worker/render-pdf.js`, `POST /v1/convert` with the HTML the model wrote.
- Template gallery: `worker/template-data.js`, `POST /v1/render` with a saved template's id and the form's data.
- Template editor: `worker/playground.js`, `POST /v1/convert` with the HTML filled with the data (`worker/interpolate.js`).

## Run it

You need Node `^20.19.0 || >=22.12.0`, an Anthropic API key and a Revecto API key.

1. `cp .dev.vars.example .dev.vars`, then set `ANTHROPIC_API_KEY` and `REVECTO_API_KEY`.
2. `npm install`
3. `npm run dev`
4. Open http://localhost:5173 for the landing page. The chat is at `/openui-chat/`.

`npm test` runs the tests. `npm run build` then `npm run preview` serves the built output on http://localhost:4173.

## What to read

- `worker/chat.js`: the tool loop, streamed to the browser as AG-UI events.
- `worker/render-pdf.js`: the Revecto call behind the `render_pdf` tool.
- `worker/providers/`: one adapter per model provider.
- `worker/revecto.js`: the Revecto call the three demos share.
- `worker/templates.js`: the template gallery's route; `worker/template-data.js`: its field validation and `data` builders.
- `document-templates/`: the gallery's template sources.
- `src/templates/`: the gallery page.
- `worker/playground.js`: the template editor's validation, Mustache fill and Revecto call.
- `worker/interpolate.js`: the Mustache fill, with Revecto's semantics and step budget; the 512 KB output limit is the demo's own.
- `playground-examples/`: copies of the docs examples' HTML, the editor's examples.
- `src/editor/`: the template editor page.
- `src/landing/`: the demo home.
- `src/components/ui/`, `src/lib/` and `src/hooks/`: the Revecto design system's components, copied as plain files.
- `worker/hosted/guard.js`: the bot check, rate limit and daily budget each hosted demo runs.
- `src/`: the chat page, the demo header and the PDF viewer.

The tool-call row is hidden. To see each call's arguments and result while debugging, delete `ToolCallTimeline: () => null` in `src/App.jsx`.

`worker/hosted/` holds rate limits and bot checks for a public deployment. You can delete it, with `wrangler.hosted.jsonc`, the `:hosted` scripts, the `build:hosted` step in `.github/workflows/ci.yaml` and `@sentry/cloudflare`.

`public/robots.txt`, `public/sitemap.xml` and the files in `public/.well-known/` name demo.revecto.dev, and the `Link` header in `public/_headers` points to the Revecto API. Change them to your own host, or delete them, before you deploy.

## Switching model

Set `MODEL` in `.dev.vars` to `provider:model`. The default is `anthropic:claude-haiku-5-5`.

- `anthropic:<id>` uses `ANTHROPIC_API_KEY`.
- `workers-ai:<id>`, such as `workers-ai:@cf/zai-org/glm-4.7-flash`, uses `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_TOKEN`.

## From another device

`npm run dev -- --host 0.0.0.0` serves the demos on your network, where anyone can spend your keys. Browsers only offer `crypto.randomUUID` on HTTPS and localhost, so on a LAN address the chat needs HTTPS.

## Hosted settings

The hosted Worker gives each demo its own daily budget.

- `DAILY_LIMIT_CHAT`: the chat's daily request limit, a positive integer.
- `DAILY_LIMIT_TEMPLATES`: the template gallery's daily request limit, a positive integer.
- `DAILY_LIMIT_PLAYGROUND`: the template editor's daily request limit, a positive integer.
- `TEMPLATE_INVOICE_ID`, `TEMPLATE_RECEIPT_ID`, `TEMPLATE_CERTIFICATE_ID` and `TEMPLATE_REPORT_ID`: the ids of the gallery's saved templates.

## The renderer

The chat renders with Revecto's `forme` engine, which accepts a strict CSS subset. `scripts/system-prompt.mjs` gives the model its rules, and a refused document returns the list of unsupported features for the model to fix. In `worker/hosted/`, a document the model wrote gets one hidden retry, and a refused pasted document returns its reason to the visitor, so their design is never changed.

## Template gallery

`document-templates/` holds the gallery's four templates: `invoice.html`, `receipt.html`, `certificate.html` and `report.html`. Your Revecto project needs a plan that allows at least four templates; Free allows 2.

For each file:

1. In the dashboard, open Templates › "New template", enter a Name and click "Create template".
2. In the editor, replace the HTML with the file's content, then click `Publish v<N>`, because `/v1/render` renders the published version.
3. Copy the id from the editor's URL (`/templates/<id>`) into the matching `TEMPLATE_<NAME>_ID`.

When you edit a template in the dashboard, copy it back into `document-templates/`.

The gallery shows `public/samples/<id>.pdf` until you create a PDF, and the editor shows it for a gallery template until the first render. `npm run samples` renders the four samples with `REVECTO_API_KEY` and the four `TEMPLATE_<NAME>_ID` values from the environment (and `REVECTO_API_URL`, default `https://api.eu.revecto.dev`) and writes them to `public/samples/`; run it again after you change a template.

## Template editor

The page at `/editor/` sends `{ html, data, engine, options? }` to `POST /playground/api/render`. The Worker fills the HTML with the data through Mustache 4.2.0, as Revecto fills a saved template (`{{x}}` escaped, `{{{x}}}` raw, no partials), then sends it to `POST /v1/convert`.
The HTML is limited to 100 KB, the data to 32 KB of JSON, the filled HTML to 512 KB and the fill to 250,000 steps.
`/editor/?template=<id>` opens a gallery template (`invoice`, `receipt`, `certificate` or `report`) with its HTML and the data the gallery sends for its sample; the gallery's "Open in editor" links there. Picking a starter writes it to `?starter=<starter id>`, which opens it again on reload.
"Render PDF" or Cmd/Ctrl+Enter renders; with Auto-render on, a render runs 1.5 s after the last edit.
