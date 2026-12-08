import * as React from 'react'
import { FileText } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from './badge'
import { Button } from './button'
import { PreviewToolbar } from './preview-toolbar'
import type { PageSize } from './preview-toolbar.constants'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from './resizable'
import { Tabs, TabsList, TabsPanel, TabsTab } from './tabs'

export interface TemplatePreviewProps extends React.ComponentProps<'div'> {
  /** Label at the far left of the header bar. */
  label?: string
  /** Template chip name (teal hue). */
  templateName?: string
  /** Editor tabs — what the left pane is editing. */
  tabs?: string[]
  activeTab?: string
  onTabChange?: (tab: string) => void
  /** Left-pane content, per tab. Keyed by tab name; falls back to `editor`. */
  editorByTab?: Record<string, React.ReactNode>
  /** Left-pane content when not split by tab (or the fallback for `editorByTab`). */
  editor?: React.ReactNode
  /** Right-pane content — the rendered page. */
  preview?: React.ReactNode
  /** Renders the green dot + status word. Set false to hide. */
  live?: boolean
  liveLabel?: string
  /** Fired by the Render action. Presentational — the consumer does the work. */
  onRender?: () => void
  renderLabel?: string
  /** Consumer controls shown in the header before the status and the Render action. */
  actions?: React.ReactNode
  /** File name shown on the preview toolbar. */
  fileName?: string
  /** Default width (%) of the editor pane. */
  defaultEditorSize?: number
  /** Current 1-based page shown in the toolbar indicator. Defaults to 1. */
  page?: number
  /** Total pages shown in the toolbar indicator. Defaults to 1. */
  pageCount?: number
  /** Controlled paper size; omit to let the shell own it (starts at 'A4'). */
  pageSize?: PageSize
  onPageSizeChange?: (size: PageSize) => void
  /** Shows the toolbar's paper-size select. Set false to hide it. Defaults to true. */
  showPageSize?: boolean
  /** Shows the toolbar's download action when set. */
  onDownload?: () => void
  /** Controlled zoom as a fraction (1 = 100%); omit to let the shell own it (starts at 1). */
  zoom?: number
  /** Fired with the toolbar's next zoom stop, whether zoom is controlled or not. */
  onZoomChange?: (zoom: number) => void
  /**
   * `'page'` (default) scales `preview` on a padded scrolling stage; `'viewport'` renders
   * `preview` untransformed in a non-scrolling `relative` stage, whose child must be
   * `absolute inset-0 overflow-auto` and apply `zoom` itself.
   */
  stage?: 'page' | 'viewport'
}

/**
 * The template-editor shell: one screen, a resizable split of the source editor
 * (left, with tabs for what's being edited) and the rendered page (right, on a
 * stage under the `PreviewToolbar` with zoom + desktop/mobile). It ships no
 * content of its own — pass the editor and the rendered page in as slots.
 * `Render` fires `onRender`; wiring it to a real file is the consumer's job.
 */
export function TemplatePreview({
  label = 'Template preview',
  templateName = 'invoice-v2',
  tabs = ['Template', 'Data', 'Settings'],
  activeTab,
  onTabChange,
  editorByTab,
  editor,
  preview,
  live = true,
  liveLabel = 'Live',
  onRender,
  renderLabel = 'Render PDF',
  actions,
  fileName = 'invoice-v2.pdf',
  defaultEditorSize = 46,
  page = 1,
  pageCount = 1,
  pageSize: pageSizeProp,
  onPageSizeChange,
  showPageSize = true,
  onDownload,
  zoom: zoomProp,
  onZoomChange,
  stage = 'page',
  className,
  ...props
}: TemplatePreviewProps) {
  const [zoomState, setZoomState] = React.useState(1)
  const zoom = zoomProp ?? zoomState
  const handleZoom = (z: number) => {
    if (zoomProp === undefined) setZoomState(z)
    onZoomChange?.(z)
  }
  const pageRef = React.useRef<HTMLDivElement>(null)
  const [pageWidth, setPageWidth] = React.useState<number | null>(null)
  React.useEffect(() => {
    const el = pageRef.current
    if (!el) return
    // Fractional, untransformed border-box width; offsetWidth would round and shift the centering.
    const ro = new ResizeObserver(([entry]) => setPageWidth(entry.borderBoxSize[0].inlineSize))
    ro.observe(el)
    return () => ro.disconnect()
  }, [stage])
  const [pageSizeState, setPageSizeState] = React.useState<PageSize>('A4')
  const pageSize = pageSizeProp ?? pageSizeState
  const handlePageSize = (s: PageSize) => {
    if (pageSizeProp === undefined) setPageSizeState(s)
    onPageSizeChange?.(s)
  }

  const editorFor = (tab: string) => editorByTab?.[tab] ?? editor

  return (
    <div
      data-slot="template-preview"
      className={cn('flex h-full flex-col overflow-hidden rounded-md border bg-card', className)}
      {...props}
    >
      {/* Header bar */}
      <div
        data-slot="template-preview-header"
        className="flex h-11 shrink-0 items-center justify-between gap-3 border-b px-4"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="shrink-0 text-sm font-semibold whitespace-nowrap text-foreground">
            {label}
          </span>
          <Badge
            variant="secondary"
            className="min-w-0 shrink gap-1.5 text-template-teal bg-template-teal-tint"
          >
            <FileText className="size-3" strokeWidth={1.8} />
            <span className="truncate">{templateName}</span>
          </Badge>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {actions}
          {live && (
            <span
              data-slot="template-preview-status"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground"
            >
              <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
              {liveLabel}
            </span>
          )}
          <Button variant="default" size="sm" onClick={onRender}>
            {renderLabel}
          </Button>
        </div>
      </div>

      {/* One screen: source editor | rendered page, resizable */}
      <ResizablePanelGroup orientation="horizontal" className="flex-1">
        <ResizablePanel defaultSize={defaultEditorSize} minSize={25}>
          <Tabs
            value={activeTab}
            defaultValue={tabs[0]}
            onValueChange={(value) => onTabChange?.(value as string)}
            className="h-full gap-0"
          >
            {/* Sub-header: a fixed-height strip owns the border and height so the
                two panes line up regardless of their inner content. */}
            <div className="flex h-10 shrink-0 items-center border-b px-2">
              <TabsList variant="underline">
                {tabs.map((tab) => (
                  <TabsTab key={tab} value={tab}>
                    {tab}
                  </TabsTab>
                ))}
              </TabsList>
            </div>
            {tabs.map((tab) => (
              <TabsPanel key={tab} value={tab} className="min-h-0 flex-1 overflow-auto">
                {editorFor(tab)}
              </TabsPanel>
            ))}
          </Tabs>
        </ResizablePanel>

        <ResizableHandle withHandle />

        <ResizablePanel defaultSize={100 - defaultEditorSize} minSize={25}>
          <div className="flex h-full flex-col">
            <div className="h-10 shrink-0 border-b">
              <PreviewToolbar
                title={fileName}
                page={page}
                pageCount={pageCount}
                zoom={zoom}
                onZoomChange={handleZoom}
                pageSize={showPageSize ? pageSize : undefined}
                onPageSizeChange={showPageSize ? handlePageSize : undefined}
                onDownload={onDownload}
                className="h-full flex-nowrap border-0 py-0"
              />
            </div>
            {stage === 'viewport' ? (
              <div
                data-slot="template-preview-stage"
                data-page-size={pageSize}
                className="relative flex-1 overflow-hidden bg-surface-2"
              >
                {preview}
              </div>
            ) : (
              <div
                data-slot="template-preview-stage"
                data-page-size={pageSize}
                className="flex flex-1 justify-center-safe overflow-auto bg-surface-2 p-6"
              >
                {/* The page fills the pane height at 100% (base), then zoom scales it
                    as a rigid document via transform from its top-left corner. A
                    transform does not change layout width, so the sizer takes the
                    scaled width and the stage scrolls horizontally from the page's
                    left edge; the page stays a content-sized flex item so its measured
                    width never depends on the sizer. */}
                <div
                  data-slot="template-preview-sizer"
                  className="flex h-full shrink-0"
                  style={{ width: zoom === 1 || pageWidth === null ? undefined : pageWidth * zoom }}
                >
                  <div
                    ref={pageRef}
                    data-slot="template-preview-page"
                    className="h-full shrink-0 origin-top-left"
                    style={{ transform: `scale(${zoom})` }}
                  >
                    {preview}
                  </div>
                </div>
              </div>
            )}
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  )
}
