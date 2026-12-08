import { useEffect, useMemo, useState } from "react";
import { PlusIcon, XIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { HttpChip } from "@/components/ui/http-chip";
import { Input } from "@/components/ui/input";
import { PreviewToolbar } from "@/components/ui/preview-toolbar";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { ToastProvider, toastManager } from "@/components/ui/toast";
import { useMediaQuery } from "@/hooks/use-media-query";
import { DemoHeader } from "../demo-header.jsx";
import { useLeaveGuard } from "../leave-guard.js";
import { EXAMPLES } from "../links.js";
import { PdfPages } from "../PdfPages.jsx";
import { FirstPage } from "../PdfPreview.jsx";
import { pdfBytes, saveBlob } from "../pdf-file.js";
import { verifiedFetch } from "../verified-fetch.js";
import { apiCallCommand } from "./api-call.js";
import { TEMPLATES, emptyRow, requestFields } from "./forms.js";

const FALLBACK_ERROR = "Something went wrong. Try again.";
const mono = "font-mono text-xs text-text-secondary";

const initialValues = () => Object.fromEntries(TEMPLATES.map(({ id, sample }) => [id, structuredClone(sample)]));
const SAMPLE_VALUES = JSON.stringify(initialValues());

/** The template `?template=<id>` names, or the first one. */
const templateFor = (search) => {
  const id = new URLSearchParams(search).get("template");
  return TEMPLATES.some((template) => template.id === id) ? id : TEMPLATES[0].id;
};

// One fetch per sample for the page's lifetime, shared by every viewer that shows it.
const samples = new Map();
const sampleBytes = (id) => {
  if (!samples.has(id)) {
    samples.set(
      id,
      fetch(`/samples/${id}.pdf`).then((response) => {
        if (!response.ok) throw new Error(`/samples/${id}.pdf answered ${response.status}`);
        return response.arrayBuffer();
      }),
    );
  }
  return samples.get(id);
};

/** The sample PDF of a template as `{ bytes }`, `{ error }` once it fails, or `{}` while it loads. */
function useSample(id) {
  const [state, setState] = useState({ id, value: {} });
  useEffect(() => {
    let active = true;
    sampleBytes(id).then(
      (bytes) => active && setState({ id, value: { bytes } }),
      () => active && setState({ id, value: { error: true } }),
    );
    return () => {
      active = false;
    };
  }, [id]);
  return state.id === id ? state.value : {};
}

function Control({ id, field, value, onChange, label }) {
  if (field.type === "select") {
    return (
      <Select items={field.options.map((option) => ({ value: option, label: option }))} value={value} onValueChange={onChange}>
        <SelectTrigger id={id} aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectPopup>
          {field.options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
    );
  }
  return (
    <Input
      id={id}
      type={field.type}
      step={field.type === "number" ? "any" : undefined}
      inputMode={field.type === "number" ? "decimal" : undefined}
      aria-label={label}
      className={field.type === "number" ? "[&_input]:text-right [&_input]:tabular-nums" : undefined}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function SingleField({ id, field, value, onChange }) {
  return (
    <Field className="min-w-0">
      <FieldLabel className={`${mono} sm:text-xs`} htmlFor={id}>
        {field.label}
      </FieldLabel>
      <Control id={id} field={field} value={value} onChange={onChange} />
    </Field>
  );
}

/** A number column wide enough for its one-line mono header and its longest sample value, and never under 5rem. */
function numberColumnWidth(cell, sampleRows) {
  const digits = Math.max(...sampleRows.map((row) => String(row[cell.name]).length));
  return `${Math.max(5, Math.ceil(cell.label.length / 2) + 1, Math.ceil(digits * 0.6 + 2.5))}rem`;
}

/**
 * A list field as a table: one row per entry, the text columns taking the width the number columns
 * leave. In a container narrower than 26rem each row stacks instead: the text cells on their own
 * line, then the numbers, each under its own visible label.
 */
function ListField({ template, field, rows, sampleRows, onChange, onRemove }) {
  const setCell = (index, name, value) => onChange(rows.map((row, i) => (i === index ? { ...row, [name]: value } : row)));
  const headingId = `${template}-${field.name}-heading`;
  const numbers = field.fields.filter((cell) => cell.type === "number").length;
  const stacked = { gridTemplateColumns: `repeat(${numbers}, minmax(0, 1fr)) auto` };
  return (
    <section className="@container col-span-full" aria-labelledby={headingId}>
      <h3 id={headingId} className="text-sm font-medium text-foreground">
        {field.label}
      </h3>
      <table className="mt-2 block w-full @min-[26rem]:-mx-1 @min-[26rem]:table @min-[26rem]:w-[calc(100%+--spacing(2))] @min-[26rem]:table-fixed @min-[26rem]:border-separate @min-[26rem]:border-spacing-y-2">
        <colgroup>
          {field.fields.map((cell) => (
            <col key={cell.name} style={cell.type === "number" ? { width: numberColumnWidth(cell, sampleRows) } : undefined} />
          ))}
          <col className="w-10" />
        </colgroup>
        <thead className="hidden @min-[26rem]:table-header-group">
          <tr>
            {field.fields.map((cell) => (
              <th key={cell.name} scope="col" className={`${mono} px-1 font-medium whitespace-nowrap ${cell.type === "number" ? "text-right" : "text-left"}`}>
                {cell.label}
              </th>
            ))}
            <th scope="col">
              <span className="sr-only">Remove</span>
            </th>
          </tr>
        </thead>
        <tbody className="block @min-[26rem]:table-row-group">
          {rows.map((row, index) => (
            <tr key={index} className="grid items-end gap-x-2 gap-y-2 border-b py-3 @min-[26rem]:table-row @min-[26rem]:border-0 @min-[26rem]:py-0" style={stacked}>
              {field.fields.map((cell) => (
                <td
                  key={cell.name}
                  className={`flex flex-col gap-1 @min-[26rem]:table-cell @min-[26rem]:px-1 @min-[26rem]:align-middle ${cell.type === "number" ? "" : "col-span-full"}`}
                >
                  <span className={`${mono} font-medium @min-[26rem]:hidden`} aria-hidden="true">
                    {cell.label}
                  </span>
                  <Control
                    id={`${template}-${field.name}-${index}-${cell.name}`}
                    field={cell}
                    label={`${cell.label}, row ${index + 1}`}
                    value={row[cell.name]}
                    onChange={(value) => setCell(index, cell.name, value)}
                  />
                </td>
              ))}
              <td className="text-right @min-[26rem]:table-cell @min-[26rem]:px-1 @min-[26rem]:align-middle">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove row ${index + 1}`}
                  disabled={rows.length <= field.min}
                  onClick={() => onRemove(index)}
                >
                  <XIcon />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Button className="mt-1" variant="ghost" size="sm" disabled={rows.length >= field.max} onClick={() => onChange([...rows, emptyRow(field)])}>
        <PlusIcon />
        Add row
      </Button>
    </section>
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
  return { result: { ...body, template: template.id, bytes: pdfBytes(body.pdf_base64).buffer } };
}

function status(busy, result) {
  if (busy) return "Creating…";
  if (!result) return "Showing the sample PDF";
  return typeof result.render_ms === "number" ? `Created in ${result.render_ms} ms` : "Created";
}

function FormPane({ template, values, onChange, onRemoveRow, busy, outcome, onSubmit }) {
  const result = outcome?.result;
  return (
    <form className="flex min-h-0 flex-col border-b bg-card md:border-e md:border-b-0" noValidate onSubmit={onSubmit}>
      <div className="border-b px-6 py-4">
        <h2 className="text-base font-semibold text-foreground">{template.name}</h2>
        <p className="mt-1 text-sm text-text-secondary">{template.description}</p>
        <p className={`${mono} mt-2 flex items-center gap-2`}>
          <HttpChip>POST</HttpChip>
          <span>/v1/render · template {template.id}</span>
        </p>
      </div>
      <div className="scrollbar-thin @container min-h-0 flex-1 overflow-y-auto px-6 py-6">
        <div className="grid content-start gap-4 @md:grid-cols-2">
        {template.fields.map((field) =>
          field.type === "list" ? (
            <ListField
              key={field.name}
              template={template.id}
              field={field}
              rows={values[field.name]}
              sampleRows={template.sample[field.name]}
              onChange={(rows) => onChange(field.name, rows)}
              onRemove={(index) => onRemoveRow(field, index)}
            />
          ) : (
            <SingleField
              key={field.name}
              id={`${template.id}-${field.name}`}
              field={field}
              value={values[field.name]}
              onChange={(value) => onChange(field.name, value)}
            />
          ),
        )}
        </div>
      </div>
      <div className="flex flex-col gap-3 border-t px-6 py-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button type="submit" loading={busy}>
            Create PDF
          </Button>
          <Button variant="outline" render={<a href={`/editor/?template=${template.id}`} />}>
            Open in editor
          </Button>
          <p className={mono} aria-live="polite">
            {status(busy, result)}
          </p>
        </div>
        {outcome?.error && (
          <Alert variant="error">
            <AlertDescription>{outcome.error}</AlertDescription>
          </Alert>
        )}
        {result && (
          <details className="text-sm">
            <summary className="inline-flex h-6 cursor-pointer items-center rounded-sm text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              Show the API call
            </summary>
            <pre className="scrollbar-thin mt-2 max-h-64 overflow-auto rounded-md border bg-bg-code p-4 font-mono text-xs text-code-plain">
              <code>{apiCallCommand(result.template, result.request)}</code>
            </pre>
          </details>
        )}
      </div>
    </form>
  );
}

function ViewerPane({ template, result }) {
  const sample = useSample(template.id);
  const bytes = result?.bytes ?? sample.bytes;
  const filename = result?.filename ?? `${template.id}.pdf`;
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [failedFor, setFailedFor] = useState(null);
  const failed = (!result && sample.error) || (bytes && failedFor === bytes);

  return (
    <section className="flex h-[70vh] min-h-0 flex-col md:h-auto" aria-label="PDF preview">
      <PreviewToolbar
        className="h-12 shrink-0 flex-nowrap py-0 [&_[data-slot=preview-toolbar-pages]]:whitespace-nowrap"
        title={filename}
        page={page}
        pageCount={pageCount}
        zoom={zoom}
        onZoomChange={setZoom}
        onDownload={bytes ? () => saveBlob(filename, new Blob([bytes], { type: "application/pdf" })) : undefined}
      >
        <span className={`${mono} hidden shrink-0 rounded-sm border px-2 py-0.5 whitespace-nowrap xl:inline`}>{template.page}</span>
      </PreviewToolbar>
      <div className="bg-grid relative min-h-0 flex-1 overflow-hidden bg-background">
        {failed ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Preview unavailable</EmptyTitle>
              <EmptyDescription>This PDF can't be shown here. Download it to open it.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          bytes && (
            <PdfPages data={bytes} zoom={zoom} onPageCount={setPageCount} onPageChange={setPage} onError={() => setFailedFor(bytes)} />
          )
        )}
      </div>
    </section>
  );
}

function RailTab({ template, vertical }) {
  return (
    <TabsTab
      value={template.id}
      className={
        vertical
          ? "h-auto w-full justify-start gap-3 rounded-lg sm:h-auto border border-transparent p-2 text-left data-active:border-iris/30 data-active:bg-iris-tint"
          : undefined
      }
    >
      {vertical && (
        <span className="grid size-16 shrink-0 place-items-center rounded-md border bg-surface-2 [&_canvas]:h-auto [&_canvas]:max-h-14 [&_canvas]:w-auto [&_canvas]:max-w-14 [&_canvas]:bg-white [&_canvas]:shadow-sm">
          <FirstPage url={`/samples/${template.id}.pdf`} width={56} fallback={null} />
        </span>
      )}
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium text-foreground">{template.name}</span>
        {vertical && <span className={mono}>{template.page}</span>}
      </span>
    </TabsTab>
  );
}

/**
 * The template gallery: a rail of the four templates, the selected one's form and a viewer that
 * shows its sample PDF until Create PDF replaces it with the rendered one. Below `lg` the rail is a
 * row of tabs above the form and the viewer.
 */
export function TemplatesPage() {
  const [selected, setSelected] = useState(() => templateFor(window.location.search));
  const [values, setValues] = useState(initialValues);
  const [busy, setBusy] = useState({});
  const [outcomes, setOutcomes] = useState({});
  const vertical = useMediaQuery("lg");
  const edited = useMemo(() => JSON.stringify(values) !== SAMPLE_VALUES, [values]);
  useLeaveGuard(edited);

  const select = (id) => {
    setSelected(id);
    const url = new URL(window.location.href);
    url.searchParams.set("template", id);
    window.history.replaceState(null, "", url);
  };

  const setField = (id, name, update) =>
    setValues((previous) => ({ ...previous, [id]: { ...previous[id], [name]: update(previous[id][name]) } }));

  const setValue = (name, value) => setField(selected, name, () => value);

  // A removed row can be put back at its place from the toast, as long as the list has room for it.
  const removeRow = (field, index) => {
    const id = selected;
    const row = values[id][field.name][index];
    setField(id, field.name, (rows) => rows.filter((_, i) => i !== index));
    const toastId = toastManager.add({
      title: `Row ${index + 1} removed`,
      actionProps: {
        children: "Undo",
        onClick: () => {
          setField(id, field.name, (rows) => (rows.length < field.max ? [...rows.slice(0, index), row, ...rows.slice(index)] : rows));
          toastManager.close(toastId);
        },
      },
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    const template = TEMPLATES.find(({ id }) => id === selected);
    const { id } = template;
    if (busy[id]) return;
    setBusy((previous) => ({ ...previous, [id]: true }));
    setOutcomes((previous) => ({ ...previous, [id]: { result: previous[id]?.result } }));
    let outcome;
    try {
      outcome = await renderTemplate(template, values[id]);
    } catch (error) {
      outcome = { error: error?.message || FALLBACK_ERROR };
    }
    // A failed render keeps the last rendered PDF on screen.
    setOutcomes((previous) => ({ ...previous, [id]: outcome.result ? outcome : { ...outcome, result: previous[id]?.result } }));
    setBusy((previous) => ({ ...previous, [id]: false }));
  };

  return (
    <div className="flex min-h-dvh flex-col md:h-dvh">
      <DemoHeader page="Template gallery" example={EXAMPLES.templates} />
      <Tabs
        value={selected}
        onValueChange={select}
        orientation={vertical ? "vertical" : "horizontal"}
        className="min-h-0 flex-1 gap-0"
      >
        <nav
          className="scrollbar-thin shrink-0 overflow-x-auto border-b px-4 lg:bg-grid lg:w-60 lg:overflow-y-auto lg:border-e lg:border-b-0 lg:px-3 lg:py-5"
          aria-label="Templates"
        >
          <p className={`${mono} hidden px-2 pb-3 lg:block`}>Templates</p>
          <TabsList variant="underline" className={vertical ? "w-full gap-1 [&>[data-slot=tab-indicator]]:hidden" : undefined}>
            {TEMPLATES.map((item) => (
              <RailTab key={item.id} template={item} vertical={vertical} />
            ))}
          </TabsList>
        </nav>
        {TEMPLATES.map((item) => (
          <TabsPanel
            key={item.id}
            value={item.id}
            className="grid min-h-0 flex-1 outline-none md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)] lg:grid-cols-[minmax(360px,min(520px,50%))_minmax(0,1fr)]"
          >
            <FormPane
              template={item}
              values={values[item.id]}
              onChange={setValue}
              onRemoveRow={removeRow}
              busy={Boolean(busy[item.id])}
              outcome={outcomes[item.id]}
              onSubmit={submit}
            />
            <ViewerPane template={item} result={outcomes[item.id]?.result} />
          </TabsPanel>
        ))}
      </Tabs>
      <ToastProvider />
    </div>
  );
}
