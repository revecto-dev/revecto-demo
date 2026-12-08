export type PageSize = (typeof pageSizes)[number] // one of `pageSizes`

/** Paper sizes the page-size select offers. */
export const pageSizes = ['A4', 'Letter', 'Legal'] as const

/** Zoom stops the +/- buttons step through, as fractions (1 = 100%). */
export const zoomSteps = [0.5, 0.75, 1, 1.25, 1.5, 2] as const
