import * as React from 'react'
import { html } from '@codemirror/lang-html'
import { json } from '@codemirror/lang-json'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import CodeMirror from '@uiw/react-codemirror'

import { cn } from '@/lib/utils'

export type CodeEditorLanguage = 'html' | 'json'

export interface CodeEditorProps extends Omit<React.ComponentProps<'div'>, 'onChange'> {
  value: string
  onChange: (value: string) => void
  language: CodeEditorLanguage
  readOnly?: boolean
  /** CSS length; the editor scrolls inside it. */
  minHeight?: string
  /** Required: names the editable region for assistive tech. */
  'aria-label': string
}

// The code surface is theme-invariant (`--color-bg-code` and the `--color-code-*`
// hues are declared once, outside `:root`/`.dark`), so the theme reads the tokens
// directly and never branches on the active theme. `dark: true` only tells
// CodeMirror to pick its dark-side defaults for the parts not overridden here.
const editorTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: 'var(--color-bg-code)',
      color: 'var(--color-code-plain)',
      fontFamily: 'var(--font-mono)',
      fontSize: '13px',
    },
    '.cm-content': {
      fontFamily: 'var(--font-mono)',
      padding: '12px 0',
    },
    '.cm-gutters': {
      backgroundColor: 'var(--color-bg-code)',
      color: 'var(--color-code-gutter)',
      border: 'none',
      paddingRight: '4px',
    },
    '.cm-activeLine': {
      backgroundColor: 'color-mix(in srgb, var(--color-code-plain) 6%, transparent)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'color-mix(in srgb, var(--color-code-plain) 6%, transparent)',
      color: 'var(--color-code-plain)',
    },
    // `drawSelection` (on via basicSetup) paints the selection as layer divs and
    // hides the native `::selection` with its own `Prec.highest` theme rule. The
    // focused rule has to restate the base dark theme's descendant chain
    // (`&dark.cm-focused > .cm-scroller > .cm-selectionLayer`) because that
    // selector carries five classes: a shorter one loses on CSS specificity no
    // matter where the extension is ordered.
    '.cm-selectionBackground': {
      backgroundColor: 'var(--color-code-selection)',
    },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': {
      backgroundColor: 'var(--color-code-selection)',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: 'var(--color-code-plain)',
    },
    // The root div owns the focus ring via `focus-within`, so the view's own
    // outline would double it.
    '&.cm-focused': {
      outline: 'none',
    },
  },
  { dark: true },
)

const highlight = HighlightStyle.define([
  { tag: [tags.tagName, tags.propertyName, tags.attributeName], color: 'var(--color-code-key)' },
  {
    tag: [tags.string, tags.number, tags.bool, tags.attributeValue],
    color: 'var(--color-code-string)',
  },
  {
    tag: [tags.punctuation, tags.comment, tags.bracket, tags.null, tags.meta],
    color: 'var(--color-code-punctuation)',
  },
])

/**
 * CodeEditor — CodeMirror 6 on the DS dark code surface, for HTML and JSON
 * source. Controlled: `value` in, `onChange` out.
 */
function CodeEditor({
  value,
  onChange,
  language,
  readOnly = false,
  minHeight = '16rem',
  className,
  'aria-label': ariaLabel,
  ...props
}: CodeEditorProps) {
  const extensions = React.useMemo(
    () => [
      language === 'html' ? html() : json(),
      syntaxHighlighting(highlight),
      EditorView.contentAttributes.of({ 'aria-label': ariaLabel }),
      EditorView.lineWrapping,
    ],
    [language, ariaLabel],
  )

  // `useCodeMirror` lists `basicSetup`, `extensions` and `onChange` in the
  // dependency array of its reconfigure effect, so all three have to be stable
  // across renders: a fresh value in any of them dispatches
  // `StateEffect.reconfigure` and rebuilds the view plugins on every keystroke.
  const basicSetup = React.useMemo(
    () => ({
      lineNumbers: true,
      foldGutter: false,
      highlightActiveLine: !readOnly,
      highlightActiveLineGutter: !readOnly,
      autocompletion: false,
    }),
    [readOnly],
  )

  // A consumer passing an inline arrow gets a new `onChange` every render, so the
  // ref holds the latest one and the wrapper handed to the view never changes.
  const onChangeRef = React.useRef(onChange)
  onChangeRef.current = onChange

  const handleChange = React.useCallback((next: string) => onChangeRef.current(next), [])

  return (
    <div
      data-slot="code-editor"
      className={cn(
        'overflow-hidden rounded-md border border-border bg-bg-code',
        'focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50',
        className,
      )}
      {...props}
    >
      <CodeMirror
        value={value}
        onChange={handleChange}
        // The wrapper defaults `theme` to its own light palette, which would
        // paint the scroller over the dark surface — the DS theme has to arrive
        // through this prop, not through `extensions`.
        theme={editorTheme}
        extensions={extensions}
        // Defaults to true, which binds Tab to indent and takes the key away from
        // focus navigation, trapping keyboard users inside the editable content.
        indentWithTab={false}
        readOnly={readOnly}
        editable={!readOnly}
        minHeight={minHeight}
        basicSetup={basicSetup}
      />
    </div>
  )
}

export { CodeEditor }
