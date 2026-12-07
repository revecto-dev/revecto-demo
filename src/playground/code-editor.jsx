import { useMemo, useRef } from "react";
import { html } from "@codemirror/lang-html";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import CodeMirror from "@uiw/react-codemirror";
import { submitBinding } from "./submit-key.js";

const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

// `dark: true` makes CodeMirror pick its dark defaults for whatever these rules leave out.
const editorTheme = EditorView.theme(
  {
    "&": {
      backgroundColor: "var(--color-bg-code)",
      color: "var(--color-code-plain)",
      fontFamily: MONO,
      fontSize: "13px",
    },
    ".cm-content": {
      fontFamily: MONO,
      padding: "12px 0",
    },
    ".cm-gutters": {
      backgroundColor: "var(--color-bg-code)",
      color: "var(--color-code-gutter)",
      border: "none",
      paddingRight: "4px",
    },
    ".cm-activeLine": {
      backgroundColor: "color-mix(in srgb, var(--color-code-plain) 6%, transparent)",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "color-mix(in srgb, var(--color-code-plain) 6%, transparent)",
      color: "var(--color-code-plain)",
    },
    // The focused selection rule repeats the base dark theme's selector chain: a shorter selector loses on specificity.
    ".cm-selectionBackground": {
      backgroundColor: "var(--color-code-selection)",
    },
    "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
      backgroundColor: "var(--color-code-selection)",
    },
    ".cm-cursor, .cm-dropCursor": {
      borderLeftColor: "var(--color-code-plain)",
    },
    // The wrapper draws the focus ring with `:focus-within`.
    "&.cm-focused": {
      outline: "none",
    },
  },
  { dark: true },
);

const highlight = HighlightStyle.define([
  { tag: [tags.tagName, tags.propertyName, tags.attributeName], color: "var(--color-code-key)" },
  { tag: [tags.string, tags.number, tags.bool, tags.attributeValue], color: "var(--color-code-string)" },
  { tag: [tags.punctuation, tags.comment, tags.bracket, tags.null, tags.meta], color: "var(--color-code-punctuation)" },
]);

/**
 * The playground's HTML editor: CodeMirror on the dark code surface. Controlled by `value` and
 * `onChange`; Mod-Enter calls `onSubmit`.
 */
export function CodeEditor({ value, onChange, onSubmit }) {
  // The view reconfigures whenever `extensions`, `basicSetup` or `onChange` changes identity, so all
  // three stay stable and the callbacks are read through refs.
  const onChangeRef = useRef(onChange);
  const onSubmitRef = useRef(onSubmit);
  onChangeRef.current = onChange;
  onSubmitRef.current = onSubmit;

  const handleChange = useMemo(() => (next) => onChangeRef.current(next), []);

  const extensions = useMemo(
    () => [
      html(),
      syntaxHighlighting(highlight),
      EditorView.contentAttributes.of({ "aria-label": "HTML" }),
      EditorView.lineWrapping,
      Prec.highest(keymap.of([submitBinding(onSubmitRef)])),
    ],
    [],
  );

  const basicSetup = useMemo(
    () => ({
      lineNumbers: true,
      foldGutter: false,
      highlightActiveLine: true,
      highlightActiveLineGutter: true,
      autocompletion: false,
    }),
    [],
  );

  return (
    <div className="code-editor">
      <CodeMirror
        value={value}
        onChange={handleChange}
        // The wrapper's default light theme would paint over the code surface unless the theme arrives here.
        theme={editorTheme}
        extensions={extensions}
        // Tab moves focus instead of indenting, so keyboard users are not trapped in the editor.
        indentWithTab={false}
        height="60vh"
        minHeight="480px"
        basicSetup={basicSetup}
      />
    </div>
  );
}
