import type { TimelineSplitConfig } from './types'

// How wide the part beside the chart can be, and is, in the room that there is.
export function splitWidths(
  { min, max, width }: Pick<TimelineSplitConfig, 'min' | 'max' | 'width'>,
  {
    gridMin,
    total,
    divider,
    chartMin,
  }: {
    // What the pinned columns of the table need.
    readonly gridMin: number
    readonly total: number
    readonly divider: number
    readonly chartMin: number
  },
) {
  const measured = total > 0 && divider > 0 && chartMin > 0
  const room = measured ? Math.max(0, total - divider - chartMin) : Infinity
  const least = Math.min(Math.max(min, gridMin), room)
  const most = Math.max(least, Math.min(max, room))
  return {
    min: least,
    max: most,
    width: Math.max(least, Math.min(most, width)),
  }
}
