import { useState } from "react";
import { DemoHeader } from "../demo-header.jsx";
import { PdfPreview } from "../PdfPreview.jsx";
import { download, pdfBlob } from "../pdf-file.js";
import { verifiedFetch } from "../verified-fetch.js";
import { EXAMPLES } from "./examples.js";
import { chooseExample, editHtml, optionsText, switchEngine } from "./state.js";

const FALLBACK_ERROR = "Something went wrong. Try again.";
const ENGINES = [
  { id: "forme", label: "Forme" },
  { id: "chromium", label: "Chromium" },
];

const engineLabel = (engine) => ENGINES.find(({ id }) => id === engine)?.label ?? engine;

function Result({ result }) {
  const { filename, pdf_base64: pdfBase64, engine, render_ms: renderMs, skipped } = result;
  return (
    <div className="playground-result">
      <PdfPreview
        filename={filename}
        bytes={pdfBlob(pdfBase64).size}
        pdfBase64={pdfBase64}
        onOpen={() => download(filename, pdfBase64)}
      />
      <div className="playground-actions">
        <button type="button" className="playground-primary" onClick={() => download(filename, pdfBase64)}>
          Download PDF
        </button>
        <span className="playground-meta">
          {engineLabel(engine)}
          {typeof renderMs === "number" && ` · ${renderMs} ms`}
        </span>
      </div>
      {skipped?.length > 0 && (
        <div className="playground-skipped">
          <p>Skipped remote resources:</p>
          <ul>
            {skipped.map(({ reason, url }, index) => (
              <li key={index}>
                {url} ({reason})
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Failure({ error, unsupported }) {
  return (
    <div className="playground-error" role="alert">
      <p>{error}</p>
      {Array.isArray(unsupported) && unsupported.length > 0 && (
        <ul>
          {unsupported.map((feature, index) => (
            <li key={index}>{feature}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function renderHtml({ html, engine, options }) {
  const response = await verifiedFetch("/playground/api/render", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ html, engine, ...(options && { options }) }),
  });
  const body = await response.json();
  if (!response.ok) {
    return { error: typeof body?.error === "string" ? body.error : FALLBACK_ERROR, unsupported: body?.unsupported };
  }
  return { result: body };
}

/** The HTML playground: edit HTML, pick an engine and render it to a PDF. */
export function PlaygroundPage() {
  const [exampleName, setExampleName] = useState(EXAMPLES[0].name);
  const [state, setState] = useState(() => chooseExample(EXAMPLES[0]));
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState(null);

  const shownOptions = optionsText(state.options);

  const selectExample = (name) => {
    setExampleName(name);
    setState(chooseExample(EXAMPLES.find((example) => example.name === name)));
  };

  const selectEngine = (engine) => {
    if (engine !== state.engine) setState(switchEngine(state, engine));
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setOutcome(null);
    try {
      setOutcome(await renderHtml(state));
    } catch (error) {
      setOutcome({ error: error?.message || FALLBACK_ERROR });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <DemoHeader title="HTML playground" />
      <main className="playground">
        <form className="playground-editor" onSubmit={submit}>
          <div className="playground-controls">
            <div className="playground-field">
              <label htmlFor="playground-example">Example</label>
              <select id="playground-example" value={exampleName} onChange={(event) => selectExample(event.target.value)}>
                {EXAMPLES.map(({ name, label }) => (
                  <option key={name} value={name}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="playground-field">
              <span id="playground-engine-label">Engine</span>
              <div className="playground-engines" role="radiogroup" aria-labelledby="playground-engine-label">
                {ENGINES.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={id === state.engine}
                    className="playground-engine"
                    onClick={() => selectEngine(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {shownOptions && <p className="playground-options">{shownOptions}</p>}
          </div>
          <textarea
            className="playground-html"
            aria-label="HTML"
            rows={30}
            spellCheck={false}
            value={state.html}
            onChange={(event) => setState(editHtml(state, event.target.value))}
          />
          <button type="submit" className="playground-primary" disabled={busy}>
            {busy ? "Rendering…" : "Render PDF"}
          </button>
        </form>
        <section className="playground-output" aria-live="polite">
          {outcome?.error && <Failure error={outcome.error} unsupported={outcome.unsupported} />}
          {outcome?.result && <Result result={outcome.result} />}
        </section>
      </main>
    </>
  );
}
