import { getDocument } from "pdfjs-dist";
import "./pdf-worker.js";

/** Opens a PDF from its bytes with pdf.js, WebAssembly off so the page's CSP needs no `'wasm-unsafe-eval'`. */
export function openPdf(data) {
  return getDocument({ data, useWasm: false });
}
