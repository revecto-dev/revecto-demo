/** The read-only text shown for each example's render options. */
const OPTIONS_TEXT = [
  [{ paper_size: "A5", tagged: false }, "Options: A5, untagged"],
  [{ paper_size: "A4" }, "Options: A4"],
  [{ landscape: true }, "Options: landscape"],
  [{ paper_size: "Letter", margin_top: "0.6in", margin_bottom: "0.6in" }, "Options: Letter, 0.6in top and bottom margins"],
];

function sameOptions(a, b) {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && a[key] === b[key]);
}

/** The editor state an example starts: its HTML, engine and options, `null` when it has none. */
export const chooseExample = (example) => ({ html: example.html, engine: example.engine, options: example.options ?? null });

/** The state with new HTML; the options stay. */
export const editHtml = (state, html) => ({ ...state, html });

/** The state with another engine; the options are cleared. */
export const switchEngine = (state, engine) => ({ ...state, engine, options: null });

/** The text shown for `options`, or `null` when there are none. */
export function optionsText(options) {
  if (options === null) return null;
  return OPTIONS_TEXT.find(([known]) => sameOptions(options, known))?.[1] ?? null;
}
