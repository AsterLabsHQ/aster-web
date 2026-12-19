import type { WindowOffsets } from '@aster/grid'
import { TimelineUpperTick } from '@aster/ui'
import { useSyncExternalStore } from 'react'
import { visibleUpperTickRect, type TimelineTick } from './scale'
import { tickRect } from './bar-parts'

export function UpperTicks({
  offsets,
  width,
  ticks,
  format,
}: {
  offsets: WindowOffsets
  width: number
  ticks: readonly TimelineTick[]
  format: (tick: TimelineTick) => string
}) {
  const offset = useSyncExternalStore(offsets.subscribe, offsets.getSnapshot)
  return ticks.map((tick) => {
    const rect = visibleUpperTickRect(tick, offset, width)
    return rect === null ? null : (
      <TimelineUpperTick
        key={tick.key}
        ref={tickRect(rect.x, rect.width)}
        label={format(tick)}
        divider={rect.width > 1}
      />
    )
  })
}
