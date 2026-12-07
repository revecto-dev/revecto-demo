import { useEffect, useRef, useState } from "react";
import { openPdf } from "./pdf-document.js";

const PREVIEW_WIDTH_PX = 280;
const UNAVAILABLE = <span className="pdf-preview-fallback">Preview unavailable</span>;

async function pdfBytes(pdfBase64, url) {
  if (pdfBase64 !== undefined) return Uint8Array.from(atob(pdfBase64), (c) => c.charCodeAt(0));
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * A PDF's first page on a canvas `width` CSS pixels wide, from `pdfBase64` or else from `url`;
 * `fallback` replaces it when the PDF cannot be read or rendered.
 */
export function FirstPage({ pdfBase64, url, width = PREVIEW_WIDTH_PX, fallback = UNAVAILABLE }) {
  const canvasRef = useRef(null);
  const source = pdfBase64 ?? url;
  const [failedFor, setFailedFor] = useState(null);

  useEffect(() => {
    let cancelled = false;
    let loadingTask = null;
    let renderTask = null;

    (async () => {
      const data = await pdfBytes(pdfBase64, url);
      if (cancelled) return;
      loadingTask = openPdf(data);
      const page = await (await loadingTask.promise).getPage(1);
      if (cancelled) return;
      const scale = (width * (window.devicePixelRatio || 1)) / page.getViewport({ scale: 1 }).width;
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      renderTask = page.render({ canvas, viewport });
      await renderTask.promise;
    })().catch(() => {
      if (!cancelled) setFailedFor(source);
    });

    return () => {
      cancelled = true;
      renderTask?.cancel();
      loadingTask?.destroy();
    };
  }, [pdfBase64, url, width, source]);

  return failedFor === source ? fallback : <canvas ref={canvasRef} />;
}

/** The file as it appears in the chat: its name, its response line and its first page, which opens the viewer. */
export function PdfPreview({ filename, bytes, pdfBase64, onOpen }) {
  return (
    <figure className="pdf-preview">
      <figcaption>
        <span className="pdf-preview-name">{filename}</span>
        <span className="pdf-preview-meta">200 · application/pdf · {Math.max(1, Math.round(bytes / 1024))} KB</span>
      </figcaption>
      <button type="button" onClick={onOpen} aria-label={`View ${filename}`}>
        <FirstPage pdfBase64={pdfBase64} />
      </button>
    </figure>
  );
}
