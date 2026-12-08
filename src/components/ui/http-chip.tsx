import * as React from 'react'

import { cn } from '@/lib/utils'
import { Badge, type BadgeProps } from '@/components/ui/badge'

export type HttpChipVariant = 'success' | 'danger' | 'method'

function variantFromCode(code: string): HttpChipVariant {
  const n = parseInt(code, 10)
  if (!Number.isNaN(n) && n >= 200 && n < 300) return 'success'
  if (!Number.isNaN(n) && n >= 400) return 'danger'
  return 'method'
}

const badgeVariant = {
  success: 'success',
  danger: 'error',
  method: 'secondary',
} as const satisfies Record<HttpChipVariant, BadgeProps['variant']>

export interface HttpChipProps extends Omit<React.ComponentProps<'span'>, 'children'> {
  /** HTTP status code (e.g. "200", "429") or method (e.g. "POST"). */
  children: string
  /** Force a variant; inferred from the code by default. */
  variant?: HttpChipVariant
}

/**
 * HTTP status/method chip — a Badge composition. `success` and `danger` map to the
 * Badge `success` and `error` variants (tinted status tokens); `method` is a neutral chip on
 * the kept `surface-2` token. The variant is inferred from the code by default.
 */
export function HttpChip({ className, children, variant, ...props }: HttpChipProps) {
  const resolved = variant ?? variantFromCode(children)
  return (
    <Badge
      data-slot="http-chip"
      variant={badgeVariant[resolved]}
      className={cn(
        'rounded-md px-2 py-0.5 font-mono leading-none',
        resolved === 'method' && 'bg-surface-2 text-foreground',
        className
      )}
      {...props}
    >
      {children}
    </Badge>
  )
}
