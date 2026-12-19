import { Check, X } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Combobox } from '@base-ui/react/combobox'
import type { FocusEvent, MouseEvent, ReactNode, RefObject } from 'react'
import { AgentAvatar, Avatar } from './avatar'
import { cn } from './cn'
import { Glyph } from './glyph'
import { disabledChoice, idOf, labelOf, type PickerItem } from './picker-items'
import { Spinner } from './spinner'
import { Tag } from './tag'

export function PickerValue({
  item,
  popup = false,
}: {
  item: PickerItem
  popup?: boolean
}) {
  if ('memberId' in item || ('kind' in item && item.kind === 'person')) {
    const name = labelOf(item)
    return (
      <>
        {item.agent === true ? (
          <AgentAvatar name={name} decorative />
        ) : (
          <Avatar memberId={idOf(item)} name={name} src={item.src} decorative />
        )}
        <span className="min-w-0 truncate">{name}</span>
      </>
    )
  }
  if (item.hue !== undefined)
    return (
      <>
        {popup && <span className="w-3.5 shrink-0" />}
        <Tag hue={item.hue} variant={item.variant}>
          {item.label}
        </Tag>
      </>
    )
  const icon = 'icon' in item && item.icon !== undefined && (
    <Glyph name={item.icon} size="sm" />
  )
  return (
    <>
      {popup ? (
        <span className="flex size-5 shrink-0 items-center justify-center">
          {icon}
        </span>
      ) : (
        icon
      )}
      <span className="min-w-0 truncate">{item.label}</span>
    </>
  )
}

export function RemoveButton({
  label,
  onRemove,
}: {
  label: string
  onRemove: () => void
}) {
  return (
    <BaseButton
      type="button"
      aria-label={label}
      tabIndex={-1}
      className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent motion-safe:transition-colors motion-safe:duration-fast"
      onClick={onRemove}
    >
      <X size="xs" />
    </BaseButton>
  )
}

export function PickerChip({
  item,
  label,
  onRemove,
}: {
  item: PickerItem
  label: string
  onRemove: (id: string) => void
}) {
  function remove() {
    onRemove(idOf(item))
  }
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-sm bg-muted pl-1 text-caption">
      <PickerValue item={item} />
      <RemoveButton label={label} onRemove={remove} />
    </span>
  )
}

export function PickerProgress({ label }: { label: string }) {
  return (
    <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-muted-foreground">
      <Spinner size="sm" label={label} />
    </span>
  )
}

export function PickerRow({
  value,
  disabled,
  children,
  candidate,
}: {
  value: string
  disabled: boolean
  children: ReactNode
  candidate?: {
    name: string
    reason: string | undefined
    onClick: (event: MouseEvent<HTMLElement>) => void
  }
}) {
  return (
    <Combobox.Item
      value={value}
      onClick={candidate?.onClick}
      disabled={disabled}
      aria-labelledby={candidate?.name}
      aria-describedby={candidate?.reason}
      className={
        candidate
          ? 'flex w-full cursor-pointer flex-col gap-1 rounded-sm px-2 py-1.5 text-left text-body select-none data-disabled:cursor-not-allowed data-disabled:text-muted-foreground data-highlighted:bg-accent'
          : 'flex min-h-control-md cursor-pointer items-center gap-2 rounded-xs px-2 select-none data-disabled:cursor-not-allowed data-disabled:opacity-60 data-highlighted:bg-accent'
      }
    >
      {children}
      {!candidate && (
        <Combobox.ItemIndicator className="ml-auto">
          <Check size="sm" />
        </Combobox.ItemIndicator>
      )}
    </Combobox.Item>
  )
}

export function PickerList({
  items,
  label,
  removable,
  popup = false,
}: {
  items: readonly PickerItem[]
  label: string
  removable?: ReadonlySet<string>
  popup?: boolean
}) {
  return (
    <Combobox.List
      aria-label={label}
      className={cn('overflow-auto', items.length === 0 && 'hidden')}
    >
      {items.map((item) => (
        <PickerRow
          key={idOf(item)}
          value={idOf(item)}
          disabled={disabledChoice(item, removable)}
        >
          <PickerValue item={item} popup={popup} />
        </PickerRow>
      ))}
    </Combobox.List>
  )
}
export function PickerInput({
  inputRef,
  label,
  placeholder,
  invalid,
  description,
  onFocus,
  onBlur,
  onKeyDown,
  start,
  end,
  progress,
  popup = false,
}: {
  inputRef: RefObject<HTMLInputElement | null>
  label: string
  placeholder: string
  invalid?: boolean
  description?: string | undefined
  onFocus?: () => void
  onBlur?: (event: FocusEvent<HTMLInputElement>) => void
  onKeyDown: NonNullable<Combobox.Input.Props['onKeyDown']>
  start: () => void
  end: () => void
  progress?: string | undefined
  popup?: boolean
}) {
  return (
    <>
      <Combobox.Input
        ref={inputRef}
        aria-label={label}
        aria-invalid={invalid === true ? true : undefined}
        aria-describedby={description}
        placeholder={placeholder}
        onCompositionStart={start}
        onCompositionEnd={end}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        onBlur={onBlur}
        className={
          popup
            ? 'min-w-0 flex-1 bg-transparent pr-8 outline-none placeholder:text-placeholder'
            : 'h-control-md w-full rounded-sm border border-input bg-card pr-8 pl-2 text-card-foreground placeholder:text-placeholder aria-invalid:border-invalid'
        }
      />
      {progress !== undefined && <PickerProgress label={progress} />}
    </>
  )
}
