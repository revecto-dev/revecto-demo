import { useEffect, useMemo, useRef, useState } from "react";
import { openPdf } from "./pdf-document.js";
import { pdfBytes } from "./pdf-file.js";

const PREVIEW_WIDTH_PX = 280;
const UNAVAILABLE = <span className="pdf-preview-fallback">Preview unavailable</span>;

/**
 * The first page of the PDF in `data` (an ArrayBuffer) on a canvas `width` CSS pixels wide; the
 * canvas stays blank while `data` is undefined. `fallback` replaces it when the PDF cannot be read
 * or rendered.
 */
export function FirstPage({ data, width = PREVIEW_WIDTH_PX, fallback = UNAVAILABLE }) {
  const canvasRef = useRef(null);
  const [failedFor, setFailedFor] = useState(null);

  useEffect(() => {
    if (!data) return undefined;
    let cancelled = false;
    let renderTask = null;
    // pdf.js transfers the buffer it is given to its worker, so it gets a copy.
    const loadingTask = openPdf(new Uint8Array(data.slice(0)));

    (async () => {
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
      if (!cancelled) setFailedFor(data);
    });

    return () => {
      cancelled = true;
      renderTask?.cancel();
      loadingTask.destroy();
    };
  }, [data, width]);

  return data && failedFor === data ? fallback : <canvas ref={canvasRef} />;
}

/** The file as it appears in the chat: its name, its response line and its first page, which opens the viewer. */
export function PdfPreview({ filename, bytes, pdfBase64, onOpen }) {
  const data = useMemo(() => pdfBytes(pdfBase64).buffer, [pdfBase64]);
  return (
    <figure className="pdf-preview">
      <figcaption>
        <span className="pdf-preview-name">{filename}</span>
        <span className="pdf-preview-meta">200 · application/pdf · {Math.max(1, Math.round(bytes / 1024))} KB</span>
      </figcaption>
      <button type="button" onClick={onOpen} aria-label={`View ${filename}`}>
        <FirstPage data={data} />
      </button>
    </figure>
  );
}
