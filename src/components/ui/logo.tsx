import * as React from 'react'

import { cn } from '@/lib/utils'

const markSizes = {
  sm: 22,
  lg: 40,
} as const

const wordmarkClasses = {
  sm: 'text-sm',
  lg: 'text-2xl',
} as const

/** Revecto mark: an iris sheet offset behind an ink sheet. */
function LogoMark({
  size = 22,
  decorative = false,
  className,
  ...props
}: Omit<React.ComponentProps<'svg'>, 'width' | 'height' | 'viewBox'> & {
  size?: number
  decorative?: boolean
}) {
  return (
    <svg
      data-slot="logo-mark"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      {...(decorative
        ? { 'aria-hidden': true }
        : { role: 'img', 'aria-label': 'Revecto' })}
      className={cn('shrink-0', className)}
      {...props}
    >
      <rect x="8" y="3" width="13" height="13" rx="3" className="fill-iris" />
      <rect x="3" y="8" width="13" height="13" rx="3" className="fill-ink" />
    </svg>
  )
}

/** Revecto mark with the optional "Revecto" wordmark. */
function Logo({
  size = 'sm',
  wordmark = true,
  className,
}: {
  size?: 'sm' | 'lg'
  wordmark?: boolean
  className?: string
}) {
  return (
    <span
      data-slot="logo"
      className={cn('flex items-center gap-2', className)}
    >
      {/* The visible wordmark names the logo, so the mark is hidden from assistive tech. */}
      <LogoMark size={markSizes[size]} decorative={wordmark} />
      {wordmark && (
        <span
          data-slot="logo-wordmark"
          className={cn(
            'font-sans font-semibold text-foreground',
            wordmarkClasses[size],
          )}
        >
          Revecto
        </span>
      )}
    </span>
  )
}

export { Logo, LogoMark }
