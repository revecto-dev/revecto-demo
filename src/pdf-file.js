/** The bytes of a PDF given as base64. */
export const pdfBytes = (base64) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

/** A PDF Blob from base64 bytes. */
export const pdfBlob = (base64) => new Blob([pdfBytes(base64)], { type: "application/pdf" });

// Long enough for the browser to start reading the blob after the click.
const DOWNLOAD_URL_TTL_MS = 40000;

/** Saves `blob` under `filename` through a temporary object URL. */
export function saveBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_TTL_MS);
}

/** Saves the base64 PDF under `filename`. */
export const download = (filename, base64) => saveBlob(filename, pdfBlob(base64));

/** The iframe src for a PDF object URL: `navpanes=0` closes Chrome's thumbnail sidebar so the page fits the width. */
export const viewerSrc = (url) => `${url}#navpanes=0`;
