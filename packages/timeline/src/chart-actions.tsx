import { Button, SplitPaneMenu } from '@aster/ui'
import { useState } from 'react'
import type { TimelineProps } from './types'

// The buttons over the chart: how wide the table is, and back to today.
export function ChartActions({
  split,
  pane: { min, max, width },
  collapsed,
  onCollapsedChange,
  label,
  disabled,
  onShowToday,
}: {
  // Only while the table and the chart are side by side.
  readonly split: TimelineProps['split'] | undefined
  readonly pane: {
    readonly min: number
    readonly max: number
    readonly width: number
  }
  readonly collapsed: boolean
  readonly onCollapsedChange: (collapsed: boolean) => void
  readonly label: string
  readonly disabled: boolean
  readonly onShowToday: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      {split && (
        <SplitPaneMenu
          width={width}
          min={min}
          max={max}
          defaultWidth={split.defaultWidth}
          collapsed={collapsed}
          onWidthChange={split.onWidthChange}
          onCollapsedChange={onCollapsedChange}
          menuLabel={split.menuLabel}
          narrowLabel={split.narrowLabel}
          widenLabel={split.widenLabel}
          resetLabel={split.resetLabel}
          collapseLabel={split.collapseLabel}
          restoreLabel={split.restoreLabel}
          open={open}
          onOpenChange={setOpen}
        />
      )}
      <Button
        variant="outline"
        size="sm"
        icon="Calendar"
        disabled={disabled}
        onClick={onShowToday}
      >
        {label}
      </Button>
    </>
  )
}
