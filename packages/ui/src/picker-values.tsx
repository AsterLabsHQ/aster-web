import { Fragment } from 'react'
import { cn } from './cn'
import { Probe, useMeasuredList } from './measured-list'
import { PickerValue } from './picker-parts'
import { labelOf, type Choice } from './picker-items'

// A name without a color or a picture needs something that says where it ends.
const plain = (item: Choice) => item.kind === 'option' && item.hue === undefined

function TriggerValue({ item, last }: { item: Choice; last: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1',
        !last && (item.kind === 'person' ? 'pr-3' : 'pr-1'),
      )}
    >
      {plain(item) ? (
        <span className="inline-flex h-control-xs items-center gap-1 rounded-xs bg-muted px-1.5">
          <PickerValue item={item} />
        </span>
      ) : (
        <PickerValue item={item} />
      )}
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
  const { frame, report, count } = useMeasuredList(values.length)
  const hidden = values.length - count
  return (
    <span
      ref={frame}
      className="relative flex min-w-0 flex-1 items-center overflow-hidden whitespace-nowrap"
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
              <TriggerValue item={item} last={index === values.length - 1} />
            </Probe>
            <Probe slot={-(index + 1)} report={report}>
              <span className="text-caption">{overflowText(index + 1)}</span>
            </Probe>
          </Fragment>
        ))}
      </span>
      {values.slice(0, count).map((item, index) => (
        <TriggerValue
          key={item.id}
          item={item}
          last={index === values.length - 1}
        />
      ))}
      {hidden > 0 && (
        <>
          <span
            className="truncate text-caption text-muted-foreground"
            aria-hidden="true"
          >
            {overflowText(hidden)}
          </span>
          <span className="sr-only">
            {overflowLabel(hidden)} {values.slice(count).map(labelOf).join(' ')}
          </span>
        </>
      )}
    </span>
  )
}
