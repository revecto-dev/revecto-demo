/**
 * The editor state a starter begins: its id, the name its PDF downloads as (kept through edits), HTML,
 * data as JSON text, engine and options (`null` when none).
 */
export const chooseStarter = (starter) => ({
  starter: starter.id,
  name: starter.name,
  html: starter.html,
  data: JSON.stringify(starter.data, null, 2),
  engine: starter.engine,
  options: starter.options,
});

/** The state with new HTML; the engine and options stay and no starter is selected. */
export const editHtml = (state, html) => ({ ...state, starter: null, html });

/** The state with new data text; the engine and options stay and no starter is selected. */
export const editData = (state, data) => ({ ...state, starter: null, data });

/** The state with another engine; the options are cleared and no starter is selected. The current engine returns `state`. */
export const switchEngine = (state, engine) =>
  engine === state.engine ? state : { ...state, starter: null, engine, options: null };

/** The state printing on `size`: the options become `{ paper_size }` and no starter is selected. */
export const choosePageSize = (state, size) =>
  state.options?.paper_size === size && Object.keys(state.options).length === 1
    ? state
    : { ...state, starter: null, options: { paper_size: size } };

/** The paper size the options print on: theirs, or the API's default, A4. */
export const pageSizeOf = (options) => options?.paper_size ?? "A4";

/** The options as one line, such as "A5, untagged", or `null` when there are none. */
export function optionsText(options) {
  if (!options) return null;
  const parts = [];
  if (options.paper_size) parts.push(options.paper_size);
  if (options.landscape) parts.push("landscape");
  if (options.tagged === false) parts.push("untagged");
  if (options.margin_top && options.margin_top === options.margin_bottom) parts.push(`${options.margin_top} top and bottom margins`);
  return parts.join(", ") || null;
}

/** The data text as `{ ok: true, value }` when it is a JSON object (blank counts as `{}`), or `{ ok: false, message }`. */
export function parseData(text) {
  if (!text.trim()) return { ok: true, value: {} };
  try {
    const value = JSON.parse(text);
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      return { ok: false, message: "Sample data must be a JSON object." };
    }
    return { ok: true, value };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Invalid JSON." };
  }
}

/** Whether a key event is Cmd+Enter or Ctrl+Enter, the editor's render shortcut. */
export const isRenderKey = (event) => event.key === "Enter" && Boolean(event.metaKey || event.ctrlKey);
