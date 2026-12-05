/** `provider:model` the chat runs on when MODEL is not set. */
export const DEFAULT_MODEL = "anthropic:claude-haiku-5-5";
/** Output token cap per model call. */
export const MAX_TOKENS = 64000;
/** Claude effort level. */
export const EFFORT = "medium";
/** Model calls allowed in one /api/chat request, tool rounds included. */
export const MAX_CALLS = 5;
/** Bytes passed to one String.fromCharCode call while base64-encoding a PDF. */
export const BASE64_CHUNK_BYTES = 32768;
/** Revecto engine that renders the PDFs. */
export const ENGINE = "forme";
/** Longest renderer refusal text passed to the model. */
export const REFUSAL_MAX_CHARS = 2000;
export const NOT_A_PDF_LINE = "This demo only creates PDFs. Describe a document or paste HTML.";
export const DAILY_LIMIT_LINE = "The demo has reached today's limit. It's back tomorrow.";
export const RATE_LIMIT_LINE = "Too many requests. Wait a minute and try again.";
export const SUMMARY_FALLBACK_LINE = "Your PDF is ready.";
export const PUBLIC_ERROR_LINE = "Something went wrong. Try again.";
export const DOCUMENT_TOO_LONG_LINE = "Document too long. Try a shorter one.";
export const RENDER_FAILED_LINE = "Rendering failed. Try again in a moment.";
export const RENDER_REFUSED_TWICE_LINE = "This document couldn't be rendered. Try again.";
export const FORME_REFUSED_LINE = "Forme can't render this document.";
export const RENDER_TOO_LARGE_LINE = "This document is too large or too slow to render. Try a smaller one.";
