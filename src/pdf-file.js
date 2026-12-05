/** A PDF Blob from base64 bytes. */
export const pdfBlob = (base64) =>
  new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: "application/pdf" });

// Long enough for the browser to start reading the blob after the click.
const DOWNLOAD_URL_TTL_MS = 40000;

/** Saves the PDF under `filename` through a temporary object URL. */
export function download(filename, base64) {
  const url = URL.createObjectURL(pdfBlob(base64));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_TTL_MS);
}

/** The iframe src for a PDF object URL: `navpanes=0` closes Chrome's thumbnail sidebar so the page fits the width. */
export const viewerSrc = (url) => `${url}#navpanes=0`;
