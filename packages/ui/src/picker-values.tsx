import { Fragment, type ReactNode } from 'react'
import { useMeasurements, useWidth } from './use-width'
import { PickerValue } from './picker-parts'
import { visibleChoices, type Choice } from './picker-items'

type Slot = number | null

function Probe({
  slot,
  report,
  children,
}: {
  slot: Slot
  report: (slot: Slot, width: number) => void
  children: ReactNode
}) {
  const attach = useWidth(slot, report)
  return (
    <span ref={attach} className="flex w-max items-center gap-1">
      {children}
    </span>
  )
}

type ValuesProps = {
  values: readonly Choice[]
  overflowText: (hidden: number) => string
  overflowLabel: (hidden: number) => string
}

export function PickerValues({
  values,
  overflowText,
  overflowLabel,
}: ValuesProps) {
  const { widths, report } = useMeasurements<Slot>()
  const frame = useWidth(null, report)
  const count = visibleChoices(
    values.length,
    widths.get(null),
    (index) => widths.get(index),
    (hidden) => widths.get(-hidden),
  )
  const hidden = values.length - count
  return (
    <span
      ref={frame}
      className="relative flex min-w-0 flex-1 items-center gap-1 overflow-hidden whitespace-nowrap"
    >
      <span
        aria-hidden="true"
        className="invisible absolute inset-0 overflow-hidden"
      >
        {values.map((item, index) => (
          <Fragment
            key={JSON.stringify([
              item,
              index,
              values.length,
              overflowText(index + 1),
            ])}
          >
            <Probe slot={index} report={report}>
              <span
                className={
                  index === values.length - 1
                    ? 'inline-flex items-center gap-1'
                    : 'inline-flex items-center gap-1 pr-1'
                }
              >
                <PickerValue item={item} />
              </span>
            </Probe>
            <Probe slot={-(index + 1)} report={report}>
              <span className="text-caption">{overflowText(index + 1)}</span>
            </Probe>
          </Fragment>
        ))}
      </span>
      {values.slice(0, count).map((item) => (
        <Fragment key={item.id}>
          <span className="inline-flex shrink-0 items-center gap-1">
            <PickerValue item={item} />
          </span>
        </Fragment>
      ))}
      {hidden > 0 && (
        <>
          <span
            className="truncate text-caption text-muted-foreground"
            aria-hidden="true"
          >
            {overflowText(hidden)}
          </span>
          <span className="sr-only">{overflowLabel(hidden)}</span>
        </>
      )}
    </span>
  )
}
