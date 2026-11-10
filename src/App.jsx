import { useEffect, useState } from "react";
import { useThread } from "@openuidev/react-headless";
import {
  AgentInterface,
  Card,
  CardHeader,
  TextCallout,
  agUIAdapter,
  defineArtifactRenderer,
  fetchLLM,
  partialJSONParse,
} from "@openuidev/react-ui";
import { openuiChatLibrary } from "@openuidev/react-ui/genui-lib";
import { historyFormat } from "./history-format.js";
import { download, pdfBlob, viewerSrc } from "./pdf-file.js";
import { PdfPreview } from "./PdfPreview.jsx";
import { createVerifier } from "./turnstile.js";
import { UserMessage } from "./UserMessage.jsx";
import logoUrl from "./revecto-logo.svg";

const apiUrl = (path) => `${import.meta.env.BASE_URL}api/${path}`;

async function loadVerifier() {
  const response = await fetch(apiUrl("config")).catch(() => null);
  if (response?.status !== 200) return null;
  const { turnstileSiteKey } = await response.json();
  const container = document.createElement("div");
  container.className = "turnstile-widget";
  document.body.append(container);
  return createVerifier(turnstileSiteKey, container);
}

// Holds a rejection until a send awaits it, which then shows it as the thread error.
const verifier = loadVerifier();
verifier.catch(() => {});

/** Adds a fresh Turnstile token to each send when the server configures a widget. */
async function verifiedFetch(input, init) {
  const widget = await verifier;
  if (widget === null) return fetch(input, init);
  return fetch(input, { ...init, headers: { ...init?.headers, "x-turnstile-token": await widget.token() } });
}

const llm = fetchLLM({
  url: apiUrl("chat"),
  streamAdapter: agUIAdapter(),
  messageFormat: historyFormat,
  fetch: verifiedFetch,
});

const reportHtml =
  '<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:sans-serif;margin:40px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:8px;text-align:left}</style></head><body><h1>Weekly report</h1><table><tr><th>Team</th><th>Shipped</th><th>Open issues</th></tr><tr><td>API</td><td>4</td><td>2</td></tr><tr><td>Dashboard</td><td>3</td><td>5</td></tr><tr><td>Docs</td><td>6</td><td>1</td></tr></table><p>All teams are on track for the release.</p></body></html>';

const starters = [
  {
    displayText: "HTML report to PDF",
    prompt: `Can you create a PDF from this HTML report?\n\n${reportHtml}`,
  },
  {
    displayText: "Invoice PDF",
    prompt: "Create a one-page invoice PDF from Acme Corp to Globex for 3 hours of consulting at $150 an hour.",
  },
  {
    displayText: "Two-page report PDF",
    prompt: "Create a two-page report PDF about our Q3 results: revenue up 11%, three regions, one table on each page.",
  },
];

function parseResponse(response) {
  if (typeof response !== "string") return null;
  try {
    const parsed = JSON.parse(response);
    return parsed !== null && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function PdfFrame({ filename, pdfBase64 }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    const objectUrl = URL.createObjectURL(pdfBlob(pdfBase64));
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [pdfBase64]);
  return url && <iframe title={filename} src={viewerSrc(url)} />;
}

/** A call with no result yet: it reads "Stopped" once the run has ended without one. */
function RenderingCard({ filename }) {
  const isRunning = useThread((state) => state.isRunning);
  return (
    <Card>
      <CardHeader title={filename} subtitle={isRunning ? "Rendering…" : "Stopped"} />
    </Card>
  );
}

const renderPdfArtifact = defineArtifactRenderer({
  type: "pdf",
  toolName: "render_pdf",
  parser({ args, response }, { isStreaming }) {
    const input = typeof args === "string" ? partialJSONParse(args) : args;
    const result = parseResponse(response);
    const filename =
      (typeof result?.filename === "string" && result.filename) ||
      (typeof input?.filename === "string" && input.filename) ||
      "document.pdf";
    const pdfBase64 = typeof result?.pdf_base64 === "string" ? result.pdf_base64 : null;
    return {
      props: {
        filename,
        done: result !== null,
        retrying: result?.retrying === true,
        bytes: result?.bytes,
        pdfBase64,
        error: typeof result?.error === "string" ? result.error : null,
        unsupported: result?.adjust === true && Array.isArray(result.unsupported) ? result.unsupported : null,
      },
      meta:
        isStreaming || pdfBase64 === null
          ? null
          : { id: `pdf:${result.tool_call_id}`, version: 1, heading: filename },
    };
  },
  preview({ filename, done, retrying, bytes, pdfBase64, error, unsupported }, controls) {
    if (retrying) return null;
    if (!done) return <RenderingCard filename={filename} />;
    if (pdfBase64 !== null) {
      return <PdfPreview filename={filename} bytes={bytes} pdfBase64={pdfBase64} onOpen={() => controls.open()} />;
    }
    const description =
      unsupported && `Unsupported: ${unsupported.join("; ")}. Adjust the HTML and send it again.`;
    return <TextCallout variant="danger" title={error} description={description} />;
  },
  actual: ({ filename, pdfBase64 }) =>
    pdfBase64 && (
      <div className="pdf-viewer">
        <button type="button" className="pdf-download" onClick={() => download(filename, pdfBase64)}>
          Download
        </button>
        <PdfFrame filename={filename} pdfBase64={pdfBase64} />
      </div>
    ),
});

const components = { UserMessage, ToolCallTimeline: () => null };

export default function App() {
  return (
    <AgentInterface
      llm={llm}
      componentLibrary={openuiChatLibrary}
      components={components}
      artifactRenderers={[renderPdfArtifact]}
      artifactAutoOpen={false}
      agentName="Revecto demo"
      logoUrl={logoUrl}
      starters={starters}
    >
      <AgentInterface.ThreadHeader showChatTitle={false} />
      <AgentInterface.SidebarHeader
        agentName={
          <span className="openui-agent-sidebar-header__agent-name demo-brand">
            <img src={logoUrl} alt="" />
            Revecto demo
          </span>
        }
      />
    </AgentInterface>
  );
}
