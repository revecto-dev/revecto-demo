import { useEffect, useRef, useState } from "react";
import { openPdf } from "./pdf-document.js";

/** Every page of a PDF, in order, each on its own canvas at the container's width when the PDF loads. */
export function PdfPages({ pdfBase64 }) {
  const containerRef = useRef(null);
  const [failedFor, setFailedFor] = useState(null);

  useEffect(() => {
    const container = containerRef.current;
    let cancelled = false;
    const renderTasks = [];
    const loadingTask = openPdf(Uint8Array.from(atob(pdfBase64), (c) => c.charCodeAt(0)));

    (async () => {
      const pdf = await loadingTask.promise;
      const targetWidth = container.clientWidth * (window.devicePixelRatio || 1);
      for (let number = 1; number <= pdf.numPages; number += 1) {
        const page = await pdf.getPage(number);
        if (cancelled) return;
        const viewport = page.getViewport({ scale: targetWidth / page.getViewport({ scale: 1 }).width });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        container.append(canvas);
        const renderTask = page.render({ canvas, viewport });
        renderTasks.push(renderTask);
        await renderTask.promise;
      }
    })().catch(() => {
      if (cancelled) return;
      container.replaceChildren();
      setFailedFor(pdfBase64);
    });

    return () => {
      cancelled = true;
      for (const renderTask of renderTasks) renderTask.cancel();
      loadingTask.destroy();
      container.replaceChildren();
    };
  }, [pdfBase64]);

  return (
    <div className="pdf-pages">
      {failedFor === pdfBase64 && <span className="pdf-preview-fallback">Preview unavailable</span>}
      <div ref={containerRef} className="pdf-pages-list" />
    </div>
  );
}
