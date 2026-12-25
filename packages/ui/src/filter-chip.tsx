import { X } from '@aster/ui/icons'
import { Button } from '@base-ui/react/button'
import { Popover } from '@base-ui/react/popover'
import { Toolbar } from '@base-ui/react/toolbar'
import { Tooltip } from '@base-ui/react/tooltip'
import type { KeyboardEvent, PointerEvent, Ref } from 'react'
import { TooltipPortal } from './tooltip'
import { useMeasurements, useWidth } from './use-width'

export type FilterChipProps = {
  field?: string | undefined
  text: string
  invalid?: boolean | undefined
  removeLabel: string
  onRemove: () => void
  onClick?: (() => void) | undefined
}

const shell =
  'inline-flex h-control-sm max-w-60 shrink-0 items-center rounded-sm bg-muted text-body whitespace-nowrap transition-opacity duration-base ease-enter motion-reduce:transition-opacity'
const face =
  'flex h-full min-w-0 cursor-pointer items-center rounded-sm pr-1 pl-2 hover:bg-muted-hover motion-safe:transition-colors motion-safe:duration-fast'
const remove =
  'inline-flex h-full w-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-muted-hover hover:text-foreground motion-safe:transition-colors motion-safe:duration-fast'

export function ChipRemove({
  label,
  onRemove,
  keepFocus = false,
}: {
  label: string
  onRemove: () => void
  keepFocus?: boolean
}) {
  function press(event: PointerEvent) {
    if (keepFocus) event.preventDefault()
  }
  return (
    <Button
      aria-label={label}
      tabIndex={-1}
      className={remove}
      onPointerDown={press}
      onClick={onRemove}
    >
      <X size="sm" />
    </Button>
  )
}

function ChipText({ chip }: { chip: FilterChipProps }) {
  return (
    <span
      className={
        chip.invalid === true ? 'text-destructive-text' : 'text-foreground'
      }
    >
      {chip.field !== undefined && (
        <>
          <span
            className={
              chip.invalid === true
                ? 'text-destructive-text'
                : 'text-muted-foreground'
            }
          >
            {chip.field}
          </span>{' '}
        </>
      )}
      {chip.text}
    </span>
  )
}

export function ChipProbe({ chip }: { chip: FilterChipProps }) {
  return (
    <span className={shell}>
      <span className={face}>
        <ChipText chip={chip} />
      </span>
      <span className={remove}>
        <X size="sm" />
      </span>
    </span>
  )
}

export function FilterChip(props: FilterChipProps) {
  return <ChipControl chip={props} />
}

export function chipName(chip: FilterChipProps) {
  return chip.field === undefined ? chip.text : chip.field + ' ' + chip.text
}

export function ChipControl({
  chip,
  toolbar,
}: {
  chip: FilterChipProps
  toolbar?: {
    attach: Ref<HTMLButtonElement>
    onFocus: () => void
    onClick: () => void
    onRemove: () => void
  }
}) {
  const { widths, report } = useMeasurements<0 | 1>()
  const frame = useWidth(0, report)
  const probe = useWidth(1, report)
  const clipped = (widths.get(1) ?? 0) > (widths.get(0) ?? 0)
  const toolbarAttach = toolbar?.attach
  const toolbarOnFocus = toolbar?.onFocus
  const toolbarOnClick = toolbar?.onClick
  const discard = toolbar?.onRemove ?? chip.onRemove
  function key(event: KeyboardEvent) {
    if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault()
      discard()
    }
  }
  const text = (
    <span ref={frame} className="relative min-w-0 truncate">
      <span
        ref={probe}
        className="invisible absolute flex w-max"
        aria-hidden="true"
      >
        <ChipText chip={chip} />
      </span>
      <ChipText chip={chip} />
    </span>
  )
  return (
    <span data-filter-chip="" className={shell}>
      <Tooltip.Root disabled={!clipped}>
        {toolbar ? (
          <Tooltip.Trigger
            render={
              <Popover.Trigger
                onClick={toolbarOnClick}
                render={
                  <Toolbar.Button
                    ref={toolbarAttach}
                    onFocus={toolbarOnFocus}
                    className={face}
                    onKeyDown={key}
                  >
                    {text}
                  </Toolbar.Button>
                }
              />
            }
          />
        ) : (
          <Tooltip.Trigger
            type="button"
            className={face}
            onClick={chip.onClick}
            onKeyDown={key}
          >
            {text}
          </Tooltip.Trigger>
        )}
        {clipped && <TooltipPortal content={chipName(chip)} />}
      </Tooltip.Root>
      <ChipRemove label={chip.removeLabel} onRemove={discard} />
    </span>
  )
}
