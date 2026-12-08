import "pdfjs-dist/web/pdf_viewer.css";
import { useEffect, useRef } from "react";
import { openPdf } from "./pdf-document.js";
// `pdf_viewer.mjs` reads `globalThis.pdfjsLib` when it evaluates, which the `pdfjs-dist` import
// behind `pdf-document.js` sets, so these imports stay below it.
import { AnnotationMode } from "pdfjs-dist";
import { EventBus, PDFViewer } from "pdfjs-dist/web/pdf_viewer.mjs";

/**
 * A PDF in pdf.js `PDFViewer`, filling a `relative` stage: the viewer renders pages lazily, scales
 * them and tracks the current page.
 *
 * Pages are scaled to fit the container, width and height, times `zoom` (1 = fit). The viewer does
 * not re-apply a preset scale by itself, so the scale is re-applied once pages are initialised, on
 * every `zoom` change and whenever the container's outer size changes. The outer size includes
 * scrollbars, so a scrollbar toggled by the fit itself does not trigger another fit. Each `data`
 * (an ArrayBuffer) gets its own viewer, torn down with the document.
 */
export function PdfPages({ data, zoom, onPageCount, onPageChange, onError }) {
  const container = useRef(null);
  const zoomRef = useRef(zoom);
  const applyScale = useRef(null);
  const callbacks = useRef({ onPageCount, onPageChange, onError });

  useEffect(() => {
    callbacks.current = { onPageCount, onPageChange, onError };
  });

  useEffect(() => {
    const element = container.current;
    let active = true;
    const controller = new AbortController();
    const eventBus = new EventBus();
    const viewer = new PDFViewer({
      container: element,
      viewer: element.firstElementChild,
      eventBus,
      textLayerMode: 0,
      annotationMode: AnnotationMode.DISABLE,
      removePageBorders: true,
      abortSignal: controller.signal,
    });

    let fitted = "";
    const size = () => `${element.offsetWidth}x${element.offsetHeight}`;
    const apply = () => {
      fitted = size();
      viewer.currentScaleValue = "page-fit";
      viewer.currentScale = viewer.currentScale * zoomRef.current;
    };

    eventBus.on("pagesinit", () => {
      if (!active) return;
      applyScale.current = apply;
      apply();
    });
    eventBus.on("pagechanging", ({ pageNumber }) => {
      if (active) callbacks.current.onPageChange(pageNumber);
    });
    eventBus.on("pagerendered", ({ error }) => {
      if (active && error) callbacks.current.onError(error.message);
    });

    const resize = new ResizeObserver(() => {
      if (applyScale.current === apply && size() !== fitted) apply();
    });
    resize.observe(element);

    // pdf.js transfers the buffer it is given to its worker, so it gets a copy.
    const task = openPdf(new Uint8Array(data.slice(0)));
    task.promise
      .then((doc) => {
        if (!active) return;
        if (doc.numPages === 0) {
          callbacks.current.onError("empty document");
          return;
        }
        callbacks.current.onPageCount(doc.numPages);
        callbacks.current.onPageChange(1);
        viewer.setDocument(doc);
      })
      .catch((error) => {
        if (active) callbacks.current.onError(error.message);
      });

    return () => {
      active = false;
      applyScale.current = null;
      resize.disconnect();
      viewer.setDocument(null);
      controller.abort();
      void viewer.l10n?.destroy();
      void task.destroy();
    };
  }, [data]);

  useEffect(() => {
    zoomRef.current = zoom;
    applyScale.current?.();
  }, [zoom]);

  return (
    <div ref={container} className="scrollbar-thin absolute inset-0 overflow-auto">
      <div className="pdfViewer" />
    </div>
  );
}
