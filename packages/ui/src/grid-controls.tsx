import { ChevronRight } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { cn } from './cn'
import { Fragment, type PointerEvent, type ReactNode } from 'react'
import { Spinner } from './spinner'
import { CheckboxControl } from './checkbox'

export function GridCheckbox({
  label,
  checked,
  disabled = false,
  busy = false,
  leading = false,
  onToggle,
}: {
  label: string
  checked: boolean | 'indeterminate'
  disabled?: boolean
  busy?: boolean
  leading?: boolean
  onToggle: (shift: boolean) => void
}) {
  function options() {
    return {
      label,
      checked,
      disabled,
      inGrid: true,
      labelHidden: true as const,
    }
  }
  return (
    <span
      data-grid-checkbox={busy ? 'busy' : 'ready'}
      className="relative inline-flex size-6 shrink-0 items-center justify-center"
    >
      <span className={busy ? 'inline-flex opacity-0' : 'inline-flex'}>
        <CheckboxControl
          options={options()}
          onGridToggle={onToggle}
          leading={leading}
        />
      </span>
      {busy && (
        <span
          className={
            leading
              ? 'pointer-events-none absolute left-0 inline-flex'
              : 'pointer-events-none absolute inline-flex'
          }
        >
          <Spinner label={label} />
        </span>
      )}
    </span>
  )
}

export function GridToggle({
  depth = 0,
  expanded,
  label,
  onToggle,
  onGuardPointerDown,
}: {
  expanded: boolean
  label: string
  onToggle: () => void
  onGuardPointerDown?: (() => boolean) | undefined
  depth?: number | undefined
}) {
  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    event.stopPropagation()
    if (event.button === 0 && onGuardPointerDown?.() === true)
      event.preventDefault()
  }
  return (
    <>
      {indent(depth)}
      <BaseButton
        type="button"
        tabIndex={-1}
        aria-label={label}
        aria-expanded={expanded}
        onPointerDown={handlePointerDown}
        onClick={onToggle}
        className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent"
      >
        <span
          aria-hidden="true"
          data-grid-chevron=""
          className={cn(
            'inline-flex shrink-0 motion-safe:transition-transform motion-safe:duration-base motion-safe:ease-enter',
            expanded && 'rotate-90',
          )}
        >
          <ChevronRight size="sm" />
        </span>
      </BaseButton>
    </>
  )
}

function indent(depth: number) {
  return Array.from({ length: depth }, (_, level) => (
    <Fragment key={level}>
      <span aria-hidden="true" className="shrink-0 ps-5" />
    </Fragment>
  ))
}

export function GridIndent({
  depth,
  leaf,
  children,
}: {
  depth: number
  leaf: boolean
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 items-center">
      {indent(depth)}
      {leaf && <span aria-hidden="true" className="size-6 shrink-0" />}
      {children}
    </div>
  )
}
