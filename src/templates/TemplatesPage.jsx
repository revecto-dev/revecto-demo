import { useState } from "react";
import { DemoHeader } from "../demo-header.jsx";
import { FirstPage, PdfPreview } from "../PdfPreview.jsx";
import { download, pdfBlob } from "../pdf-file.js";
import { verifiedFetch } from "../verified-fetch.js";
import { apiCallCommand } from "./api-call.js";
import { TEMPLATES, emptyRow, requestFields } from "./forms.js";

const FALLBACK_ERROR = "Something went wrong. Try again.";

const initialValues = () => Object.fromEntries(TEMPLATES.map(({ id, sample }) => [id, structuredClone(sample)]));

function Input({ id, field, value, onChange }) {
  if (field.type === "select") {
    return (
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {field.options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    );
  }
  return (
    <input
      id={id}
      type={field.type}
      step={field.type === "number" ? "any" : undefined}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function Field({ id, field, value, onChange }) {
  return (
    <div className="templates-field">
      <label htmlFor={id}>{field.label}</label>
      <Input id={id} field={field} value={value} onChange={onChange} />
    </div>
  );
}

function ListField({ template, field, rows, onChange }) {
  const setCell = (index, name, value) => onChange(rows.map((row, i) => (i === index ? { ...row, [name]: value } : row)));
  return (
    <fieldset className="templates-list">
      <legend>{field.label}</legend>
      {rows.map((row, index) => (
        <div className="templates-row" key={index}>
          {field.fields.map((cell) => (
            <Field
              key={cell.name}
              id={`${template}-${field.name}-${index}-${cell.name}`}
              field={cell}
              value={row[cell.name]}
              onChange={(value) => setCell(index, cell.name, value)}
            />
          ))}
          <button
            type="button"
            className="templates-secondary"
            disabled={rows.length <= field.min}
            onClick={() => onChange(rows.filter((_, i) => i !== index))}
          >
            Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        className="templates-secondary"
        disabled={rows.length >= field.max}
        onClick={() => onChange([...rows, emptyRow(field)])}
      >
        Add line
      </button>
    </fieldset>
  );
}

function Result({ result }) {
  const { filename, pdf_base64: pdfBase64, render_ms: renderMs } = result;
  return (
    <div className="templates-result">
      <PdfPreview
        filename={filename}
        bytes={pdfBlob(pdfBase64).size}
        pdfBase64={pdfBase64}
        onOpen={() => download(filename, pdfBase64)}
      />
      <div className="templates-actions">
        <button type="button" className="templates-primary" onClick={() => download(filename, pdfBase64)}>
          Download PDF
        </button>
        {typeof renderMs === "number" && <span className="templates-time">Rendered in {renderMs} ms</span>}
      </div>
      <details className="templates-api-call">
        <summary>Show the API call</summary>
        <pre>
          <code>{apiCallCommand(result.template, result.request)}</code>
        </pre>
      </details>
    </div>
  );
}

async function renderTemplate(template, values) {
  const response = await verifiedFetch("/templates/api/render", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ template: template.id, fields: requestFields(template, values) }),
  });
  const body = await response.json();
  if (!response.ok) return { error: typeof body?.error === "string" ? body.error : FALLBACK_ERROR };
  return { result: { ...body, template: template.id } };
}

/** The template gallery: pick a document, fill in its fields and render it to a PDF. */
export function TemplatesPage() {
  const [selected, setSelected] = useState(TEMPLATES[0].id);
  const [values, setValues] = useState(initialValues);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState(null);

  const template = TEMPLATES.find(({ id }) => id === selected);
  const current = values[selected];
  const setValue = (name, value) => setValues({ ...values, [selected]: { ...current, [name]: value } });

  const select = (id) => {
    setSelected(id);
    setOutcome(null);
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setOutcome(null);
    try {
      setOutcome(await renderTemplate(template, current));
    } catch (error) {
      setOutcome({ error: error?.message || FALLBACK_ERROR });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <DemoHeader title="Template gallery" />
      <main className="templates">
        <div className="templates-cards" role="radiogroup" aria-label="Template">
          {TEMPLATES.map(({ id, name, description }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={id === selected}
              className="templates-card"
              disabled={busy}
              onClick={() => select(id)}
            >
              <span className="templates-card-thumb">
                <FirstPage url={`/samples/${id}.pdf`} width={160} fallback={null} />
              </span>
              <span className="templates-card-name">{name}</span>
              <span className="templates-card-description">{description}</span>
            </button>
          ))}
        </div>
        <div className="templates-body">
          <form className="templates-form" noValidate onSubmit={submit}>
            {template.fields.map((field) =>
              field.type === "list" ? (
                <ListField
                  key={field.name}
                  template={template.id}
                  field={field}
                  rows={current[field.name]}
                  onChange={(rows) => setValue(field.name, rows)}
                />
              ) : (
                <Field
                  key={field.name}
                  id={`${template.id}-${field.name}`}
                  field={field}
                  value={current[field.name]}
                  onChange={(value) => setValue(field.name, value)}
                />
              ),
            )}
            <button type="submit" className="templates-primary" disabled={busy}>
              {busy ? "Creating…" : "Create PDF"}
            </button>
          </form>
          <section className="templates-output" aria-live="polite">
            {outcome?.error && (
              <p className="templates-error" role="alert">
                {outcome.error}
              </p>
            )}
            {outcome?.result && <Result result={outcome.result} />}
          </section>
        </div>
      </main>
    </>
  );
}
