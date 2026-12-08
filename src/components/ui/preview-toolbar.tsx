import * as React from 'react'
import { DownloadIcon, ZoomInIcon, ZoomOutIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import { Button } from './button'
import { pageSizes, zoomSteps, type PageSize } from './preview-toolbar.constants'
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from './select'

const pageSizeItems = pageSizes.map((size) => ({ label: size, value: size }))

/** Nearest stop above `zoom`; returns `zoom` itself once it is at the top. */
function nextZoom(zoom: number) {
  return zoomSteps.find((step) => step > zoom) ?? zoom
}

/** Nearest stop below `zoom`; returns `zoom` itself once it is at the bottom. */
function prevZoom(zoom: number) {
  return [...zoomSteps].reverse().find((step) => step < zoom) ?? zoom
}

export interface PreviewToolbarProps
  extends Omit<React.ComponentProps<'div'>, 'onChange' | 'title'> {
  /** Left slot — a filename, template name, or any node. Widened from the HTML
   *  `title` attribute, which only accepts a string. */
  title?: React.ReactNode
  /** Current 1-based page. Omit (with `pageCount`) to hide the indicator. */
  page?: number
  pageCount?: number
  /** Zoom as a fraction: 1 = 100%. Controlled. */
  zoom?: number
  onZoomChange?: (zoom: number) => void
  /** Shows the download button when provided. */
  onDownload?: () => void
  downloadLabel?: string
  /** Shows the paper-size select when provided. Defaults to A4. */
  pageSize?: PageSize
  onPageSizeChange?: (size: PageSize) => void
}

/**
 * Thin chrome bar for a document preview pane: title on the left, page indicator,
 * zoom stepper, and optional download / viewport actions on the right. Fully
 * controlled — it owns no viewer state, it only reports intent.
 */
export function PreviewToolbar({
  title,
  page,
  pageCount,
  zoom,
  onZoomChange,
  onDownload,
  downloadLabel = 'Download',
  pageSize,
  onPageSizeChange,
  className,
  children,
  ...props
}: PreviewToolbarProps) {
  const showPages = page !== undefined && pageCount !== undefined
  const showZoom = zoom !== undefined

  return (
    <div
      data-slot="preview-toolbar"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-3 py-1.5',
        className
      )}
      {...props}
    >
      <div data-slot="preview-toolbar-start" className="flex min-w-0 items-center gap-2">
        {title !== undefined && (
          <span
            data-slot="preview-toolbar-title"
            className="truncate text-sm font-medium text-foreground"
          >
            {title}
          </span>
        )}
        {children}
      </div>

      <div data-slot="preview-toolbar-end" className="flex items-center gap-2">
        {showPages && (
          <span
            data-slot="preview-toolbar-pages"
            aria-label={`Page ${page} of ${pageCount}`}
            className="font-mono text-xs text-text-secondary tabular-nums"
          >
            {page} / {pageCount}
          </span>
        )}

        {showZoom && (
          <div data-slot="preview-toolbar-zoom" className="flex items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Zoom out"
              disabled={zoom <= zoomSteps[0]}
              onClick={() => onZoomChange?.(prevZoom(zoom))}
            >
              <ZoomOutIcon strokeWidth={2} />
            </Button>
            <span
              data-slot="preview-toolbar-zoom-value"
              className="min-w-[42px] text-center text-xs text-text-secondary tabular-nums"
            >
              {Math.round(zoom * 100)}%
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Zoom in"
              disabled={zoom >= zoomSteps[zoomSteps.length - 1]}
              onClick={() => onZoomChange?.(nextZoom(zoom))}
            >
              <ZoomInIcon strokeWidth={2} />
            </Button>
          </div>
        )}

        {pageSize !== undefined && (
          <Select
            items={pageSizeItems}
            value={pageSize}
            onValueChange={(value) => {
              if (value !== null) onPageSizeChange?.(value)
            }}
          >
            <SelectTrigger size="sm" aria-label="Paper size" className="w-auto min-w-0">
              <SelectValue />
            </SelectTrigger>
            <SelectPopup>
              {pageSizeItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        )}

        {onDownload && (
          <Button variant="ghost" size="icon-sm" aria-label={downloadLabel} onClick={onDownload}>
            <DownloadIcon strokeWidth={2} />
          </Button>
        )}
      </div>
    </div>
  )
}
