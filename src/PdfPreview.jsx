import { useEffect, useRef, useState } from "react";
import { GlobalWorkerOptions, getDocument } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

const PREVIEW_WIDTH_PX = 280;

function FirstPage({ pdfBase64 }) {
  const canvasRef = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let renderTask = null;
    const loadingTask = getDocument({ data: Uint8Array.from(atob(pdfBase64), (c) => c.charCodeAt(0)) });

    (async () => {
      const page = await (await loadingTask.promise).getPage(1);
      if (cancelled) return;
      const scale = (PREVIEW_WIDTH_PX * (window.devicePixelRatio || 1)) / page.getViewport({ scale: 1 }).width;
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      renderTask = page.render({ canvas, viewport });
      await renderTask.promise;
    })().catch(() => {
      if (!cancelled) setFailed(true);
    });

    return () => {
      cancelled = true;
      renderTask?.cancel();
      loadingTask.destroy();
    };
  }, [pdfBase64]);

  return failed ? <span className="pdf-preview-fallback">Preview unavailable</span> : <canvas ref={canvasRef} />;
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
