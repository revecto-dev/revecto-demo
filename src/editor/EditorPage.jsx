import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { CodeEditor } from "@/components/ui/code-editor";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  Select,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { TemplatePreview } from "@/components/ui/template-preview";
import { ToastProvider, toastManager } from "@/components/ui/toast";
import { DemoHeader } from "../demo-header.jsx";
import { useLeaveGuard } from "../leave-guard.js";
import { EXAMPLES } from "../links.js";
import { PdfPages } from "../PdfPages.jsx";
import { pdfBytes, saveBlob } from "../pdf-file.js";
import { verifiedFetch } from "../verified-fetch.js";
import { STARTERS, starterFor, starterSearch } from "./starters.js";
import {
  choosePageSize,
  chooseStarter,
  editData,
  editHtml,
  isRenderKey,
  optionsText,
  pageSizeOf,
  parseData,
  switchEngine,
} from "./state.js";

const AUTO_RENDER_DELAY_MS = 1500;
// The demo allows 5 renders a minute per visitor; a refused render pauses auto-render for that minute.
const LIMIT_PAUSE_MS = 60000;
const FALLBACK_ERROR = "Something went wrong. Try again.";
const TAB_HTML = "Template HTML";
const TAB_DATA = "Sample data JSON";
const ENGINES = [
  { value: "chromium", label: "Chromium" },
  { value: "forme", label: "Forme" },
];
const STARTER_GROUPS = [...new Set(STARTERS.map(({ group }) => group))].map((group) => ({
  label: group,
  items: STARTERS.filter((starter) => starter.group === group).map(({ id, label }) => ({ value: id, label })),
}));
const CUSTOM = { value: null, label: "Custom" };
// The code editor's focus ring drawn over its content, which would cover an inset shadow; it also shows while the
// scrolling tab panel around it has keyboard focus.
const EDITOR_FRAME =
  "relative isolate rounded-none border-0 focus-within:ring-0 after:pointer-events-none after:absolute after:inset-0 after:z-10 after:hidden after:ring-[3px] after:ring-ring/50 after:ring-inset focus-within:after:block in-focus-visible:after:block";

const starterById = (id) => STARTERS.find((starter) => starter.id === id);
const engineLabel = (engine) => ENGINES.find(({ value }) => value === engine)?.label ?? engine;

/** The sample PDF of a gallery-template starter, rendered by the API from the same HTML and data. */
async function sampleOf(starter) {
  if (!starter?.id.startsWith("template:")) return null;
  const response = await fetch(`/samples/${starter.name}.pdf`);
  if (!response.ok) return null;
  return { bytes: await response.arrayBuffer(), sample: true };
}

async function requestRender({ html, data, engine, options }) {
  const response = await verifiedFetch("/playground/api/render", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ html, data, engine, ...(options && { options }) }),
  });
  const body = await response.json().catch(() => null);
  const error = typeof body?.error === "string" ? body.error : FALLBACK_ERROR;
  if (response.ok) {
    return { pdf: { bytes: pdfBytes(body.pdf_base64).buffer, engine: body.engine, renderMs: body.render_ms, skipped: body.skipped ?? [] } };
  }
  if (response.status === 400 || response.status === 422) {
    return { refused: Array.isArray(body?.unsupported) && body.unsupported.length > 0 ? `${error} ${body.unsupported.join("; ")}` : error };
  }
  return { failed: error, limited: response.status === 429 };
}

function PreviewState({ title, description }) {
  return (
    <div className="absolute inset-0 flex">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>{title}</EmptyTitle>
          {description && <EmptyDescription>{description}</EmptyDescription>}
        </EmptyHeader>
      </Empty>
    </div>
  );
}

/**
 * The template editor: the HTML and its sample JSON data, an engine, and the PDF the demo Worker
 * renders from them. Render runs on the button or Cmd/Ctrl+Enter; with Auto-render on, it also runs
 * 1.5 s after the last edit. A gallery template opens on its sample PDF until the first render.
 */
export function EditorPage() {
  const [state, setState] = useState(() => chooseStarter(starterFor(window.location.search)));
  const [tab, setTab] = useState(TAB_HTML);
  const [autoRender, setAutoRender] = useState(false);
  const [pdf, setPdf] = useState(null);
  const [refused, setRefused] = useState(null);
  const [rendering, setRendering] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [viewerError, setViewerError] = useState(null);

  // Timers and async handlers read the latest values through refs, so a render scheduled before an
  // edit still sends what the editor shows when it fires.
  const latest = useRef(state);
  latest.current = state;
  const seq = useRef(0);
  const renderTimer = useRef(undefined);
  const pausedUntil = useRef(0);

  useLeaveGuard(state.starter === null);

  const starter = starterById(state.starter);
  const parsed = parseData(state.data);
  const fileName = `${state.name ?? "template"}.pdf`;

  const renderNow = useCallback(async (manual) => {
    clearTimeout(renderTimer.current);
    const current = latest.current;
    const data = parseData(current.data);
    if (!data.ok) {
      if (manual) setTab(TAB_DATA);
      return;
    }
    const mine = ++seq.current;
    setRendering(true);
    let outcome;
    try {
      outcome = await requestRender({ ...current, data: data.value });
    } catch (error) {
      outcome = { failed: error?.message || FALLBACK_ERROR };
    }
    if (mine !== seq.current) return;
    setRendering(false);
    if (outcome.pdf) {
      setPdf(outcome.pdf);
      setRefused(null);
    } else if (outcome.refused) {
      setPdf(null);
      setRefused(outcome.refused);
    } else {
      if (outcome.limited) pausedUntil.current = Date.now() + LIMIT_PAUSE_MS;
      toastManager.add({ title: outcome.failed, type: "error" });
    }
  }, []);

  const armRender = () => {
    clearTimeout(renderTimer.current);
    if (autoRender && Date.now() >= pausedUntil.current) {
      renderTimer.current = setTimeout(() => renderNow(false), AUTO_RENDER_DELAY_MS);
    }
  };

  const update = (next) => {
    setState(next);
    latest.current = next;
    armRender();
  };

  // A starter shows its sample PDF, when it has one, until the first render replaces it.
  const showSample = useCallback((chosen) => {
    const mine = ++seq.current;
    setRendering(false);
    setRefused(null);
    setPdf(null);
    sampleOf(chosen).then((sample) => {
      if (sample && mine === seq.current) setPdf(sample);
    });
  }, []);

  useEffect(() => {
    showSample(starterById(latest.current.starter));
  }, [showSample]);

  useEffect(() => () => clearTimeout(renderTimer.current), []);

  // Leaving edits for a starter keeps them for an Undo in the toast, with the PDF they showed.
  const selectStarter = (id) => {
    const previous = state.starter === null && { state: latest.current, pdf, refused, href: window.location.href };
    const next = chooseStarter(starterById(id));
    setState(next);
    latest.current = next;
    clearTimeout(renderTimer.current);
    showSample(starterById(id));
    window.history.replaceState(null, "", starterSearch(window.location.href, id));
    if (!previous) return;
    const toastId = toastManager.add({
      title: "Your edits were replaced",
      description: `Loaded the ${starterById(id).label} starter.`,
      actionProps: {
        children: "Undo",
        onClick: () => {
          ++seq.current;
          clearTimeout(renderTimer.current);
          setState(previous.state);
          latest.current = previous.state;
          setRendering(false);
          setPdf(previous.pdf);
          setRefused(previous.refused);
          window.history.replaceState(null, "", previous.href);
          toastManager.close(toastId);
        },
      },
    });
  };

  const onAutoRenderChange = (on) => {
    setAutoRender(on);
    if (!on) clearTimeout(renderTimer.current);
    else if (Date.now() >= pausedUntil.current) renderNow(false);
  };

  const onKeyDownCapture = (event) => {
    if (!isRenderKey(event)) return;
    event.preventDefault();
    event.stopPropagation();
    renderNow(true);
  };

  const bytes = pdf?.bytes ?? null;
  const unviewable = Boolean(bytes) && viewerError === bytes;

  const preview = refused ? (
    <div className="absolute inset-0 overflow-auto p-6">
      <Alert variant="error">
        <AlertTitle>Render failed</AlertTitle>
        <AlertDescription>{refused}</AlertDescription>
      </Alert>
    </div>
  ) : unviewable ? (
    <PreviewState title="Preview unavailable" description="This PDF can't be shown here. Download it to open it." />
  ) : bytes ? (
    <PdfPages data={bytes} zoom={zoom} onPageCount={setPageCount} onPageChange={setPage} onError={() => setViewerError(bytes)} />
  ) : rendering ? (
    <PreviewState title="Rendering…" />
  ) : (
    <PreviewState title="Render to preview" description="The PDF of this template appears here." />
  );

  const meta = pdf?.sample
    ? "Sample PDF"
    : pdf
      ? [engineLabel(pdf.engine), typeof pdf.renderMs === "number" && `${pdf.renderMs} ms`].filter(Boolean).join(" · ")
      : null;
  const options = optionsText(state.options);

  return (
    <div className="flex h-dvh min-h-[560px] flex-col">
      <DemoHeader page="Template editor" example={EXAMPLES.editor} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2 lg:px-6">
        <label className="flex items-center gap-2 font-mono text-xs text-text-secondary" htmlFor="starter">
          Starter
        </label>
        <Select
          items={[CUSTOM, ...STARTER_GROUPS.flatMap(({ items }) => items)]}
          value={state.starter}
          onValueChange={(value) => value && selectStarter(value)}
        >
          <SelectTrigger id="starter" size="sm" className="w-64 min-w-0">
            <SelectValue />
          </SelectTrigger>
          <SelectPopup>
            {STARTER_GROUPS.map((group) => (
              <SelectGroup key={group.label}>
                <SelectGroupLabel>{group.label}</SelectGroupLabel>
                {group.items.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectPopup>
        </Select>
        {options && <span className="font-mono text-xs text-text-secondary">Options: {options}</span>}
        {meta && (
          <span className="ms-auto font-mono text-xs text-text-secondary" aria-live="polite">
            {meta}
          </span>
        )}
      </div>
      {pdf?.skipped?.length > 0 && (
        <div className="px-4 pt-4 lg:px-6">
          <Alert variant="warning">
            <AlertTitle>Some resources were not loaded</AlertTitle>
            <AlertDescription>
              <ul className="font-mono text-xs [overflow-wrap:anywhere]">
                {pdf.skipped.map(({ reason, url }, index) => (
                  <li key={index}>
                    {url} ({reason})
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        </div>
      )}
      <main className="bg-grid min-h-0 flex-1 p-4 lg:p-6" onKeyDownCapture={onKeyDownCapture}>
        <TemplatePreview
          label="Template"
          templateName={starter?.label ?? "Custom"}
          tabs={[TAB_HTML, TAB_DATA]}
          activeTab={tab}
          onTabChange={setTab}
          editorByTab={{
            [TAB_HTML]: (
              <CodeEditor
                value={state.html}
                onChange={(html) => update(editHtml(latest.current, html))}
                language="html"
                aria-label="Template HTML"
                minHeight="100%"
                className={`h-full ${EDITOR_FRAME}`}
              />
            ),
            [TAB_DATA]: (
              <div className="flex h-full flex-col">
                {!parsed.ok && (
                  <Alert variant="error" className="rounded-none border-x-0 border-t-0">
                    <AlertTitle>Invalid sample data</AlertTitle>
                    <AlertDescription>{parsed.message}</AlertDescription>
                  </Alert>
                )}
                <CodeEditor
                  value={state.data}
                  onChange={(data) => update(editData(latest.current, data))}
                  language="json"
                  aria-label="Sample data JSON"
                  minHeight="100%"
                  className={`min-h-0 flex-1 ${EDITOR_FRAME}`}
                />
              </div>
            ),
          }}
          preview={preview}
          live={false}
          onRender={() => renderNow(true)}
          renderLabel={rendering ? "Rendering…" : "Render PDF"}
          actions={
            <>
              <Select items={ENGINES} value={state.engine} onValueChange={(engine) => engine && update(switchEngine(latest.current, engine))}>
                <SelectTrigger size="sm" aria-label="Engine" className="w-auto min-w-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup>
                  {ENGINES.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
              <label className="flex min-h-6 items-center gap-2 text-sm whitespace-nowrap text-foreground">
                <Switch checked={autoRender} onCheckedChange={onAutoRenderChange} />
                Auto-render
              </label>
            </>
          }
          fileName={fileName}
          page={bytes ? page : 1}
          pageCount={bytes ? pageCount : 1}
          pageSize={pageSizeOf(state.options)}
          onPageSizeChange={(size) => update(choosePageSize(latest.current, size))}
          zoom={zoom}
          onZoomChange={setZoom}
          stage="viewport"
          onDownload={bytes ? () => saveBlob(fileName, new Blob([bytes], { type: "application/pdf" })) : undefined}
        />
      </main>
      <ToastProvider />
    </div>
  );
}
