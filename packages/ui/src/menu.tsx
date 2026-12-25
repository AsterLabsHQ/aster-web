import { Check, Ellipsis, type IconName } from '@aster/ui/icons'
import { Menu as BaseMenu } from '@base-ui/react/menu'
import { cva } from 'class-variance-authority'
import {
  useId,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
  type PointerEvent,
  type MouseEvent,
} from 'react'
import { Glyph } from './glyph'
import type { OverlayAlign, OverlaySide, OverlayTrigger } from './overlay-types'
import { ActionTrigger } from './controls'
import { popupSurface } from './popup-surface'
import { markPaneFocus } from './pane-focus'
import { useScope } from './scope'

export type MenuProps = {
  trigger: OverlayTrigger
  triggerRef?: RefObject<HTMLButtonElement | null> | undefined
  label: string
  inGrid?: boolean
  gridRef?: RefObject<HTMLElement | null> | undefined
  side?: OverlaySide
  align?: OverlayAlign
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: ((open: boolean) => void) | undefined
  children: ReactNode
}

export type MenuGroupProps = {
  label?: string | undefined
  children: ReactNode
}

export type MenuItemProps = {
  icon?: IconName | undefined
  shortcut?: string | undefined
  tone?: 'default' | 'destructive'
  disabled?: boolean
  onSelect?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  children: string
}

export type MenuCheckboxItemProps = {
  checked: boolean
  onCheckedChange?: ((checked: boolean) => void) | undefined
  disabled?: boolean
  children: string
}

export type MenuRadioGroupProps = {
  label: string
  value: string
  children: ReactNode
}

export type MenuRadioItemProps = Pick<
  MenuItemProps,
  'onSelect' | 'disabled' | 'children'
> & {
  value: string
  description?: string | undefined
}

const menuItem = cva(
  'flex min-h-control-md cursor-pointer gap-2 rounded-xs px-2 text-body select-none data-disabled:cursor-not-allowed data-disabled:opacity-60 data-highlighted:bg-accent',
  {
    variants: {
      tone: {
        default: 'text-popover-foreground',
        destructive: 'text-destructive-text',
      },
      described: {
        false: 'items-center',
        true: 'items-start py-1.5',
      },
    },
    defaultVariants: {
      described: false,
    },
  },
)

function wrapOpenChange(onOpenChange: MenuProps['onOpenChange']) {
  if (onOpenChange === undefined) return undefined
  return (next: boolean) => {
    onOpenChange(next)
  }
}

function keepMenuFocus(event: PointerEvent<HTMLElement>) {
  event.stopPropagation()
}

function wrapCheckedChange(
  onCheckedChange: MenuCheckboxItemProps['onCheckedChange'],
) {
  if (onCheckedChange === undefined) return undefined
  return (next: boolean) => {
    onCheckedChange(next)
  }
}

export function Menu({
  trigger,
  triggerRef,
  label,
  inGrid = false,
  gridRef,
  side = 'bottom',
  align = 'start',
  open,
  defaultOpen,
  onOpenChange,
  children,
}: MenuProps) {
  return (
    <MenuParts
      trigger={trigger}
      triggerRef={triggerRef}
      label={label}
      inGrid={inGrid}
      gridRef={gridRef}
      side={side}
      align={align}
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
    >
      {children}
    </MenuParts>
  )
}

export function MenuParts({
  toolbarTrigger,
  returnToTrigger = true,
  wide = false,
  trigger,
  triggerRef,
  inGrid = false,
  gridRef,
  label,
  side = 'bottom',
  align = 'start',
  sideOffset = 6,
  open,
  defaultOpen,
  onOpenChange,
  children,
}: MenuProps & {
  toolbarTrigger?: ReactElement
  returnToTrigger?: boolean
  wide?: boolean
  sideOffset?: number
}) {
  const { host } = useScope()
  function enter() {
    if (inGrid && gridRef) markPaneFocus(gridRef.current, true)
  }
  function leave() {
    if (inGrid && gridRef) markPaneFocus(gridRef.current, false)
  }
  // A focused popup can unmount without sending blur.
  function finish(next: boolean) {
    if (!next) leave()
  }
  return (
    <BaseMenu.Root
      onOpenChangeComplete={inGrid ? finish : undefined}
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={wrapOpenChange(onOpenChange)}
    >
      {toolbarTrigger ??
        (inGrid ? (
          <BaseMenu.Trigger
            ref={triggerRef}
            tabIndex={-1}
            onPointerDown={keepMenuFocus}
            aria-label={label}
            data-grid-menu-trigger=""
            className="ml-auto inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm group-hover:opacity-100 group-data-active:opacity-100 hover:bg-accent data-popup-open:opacity-100 motion-safe:transition-opacity motion-safe:duration-fast can-hover:opacity-0"
          >
            <Ellipsis size="xs" />
          </BaseMenu.Trigger>
        ) : (
          <ActionTrigger
            Trigger={BaseMenu.Trigger}
            trigger={trigger}
            triggerRef={triggerRef}
          />
        ))}
      <BaseMenu.Portal container={host}>
        <BaseMenu.Positioner
          side={side}
          align={align}
          sideOffset={sideOffset}
          className="z-popover"
        >
          <BaseMenu.Popup
            onFocusCapture={enter}
            onBlurCapture={leave}
            finalFocus={returnToTrigger ? gridRef : false}
            onPointerDown={inGrid ? keepMenuFocus : undefined}
            aria-label={label}
            className={
              wide
                ? popupSurface({ kind: 'mentions' })
                : popupSurface({ kind: 'menu' })
            }
          >
            {children}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  )
}

export function MenuGroup({ label, children }: MenuGroupProps) {
  return (
    <BaseMenu.Group>
      {label !== undefined && (
        <BaseMenu.GroupLabel className="flex min-h-control-sm items-center px-2 text-caption text-muted-foreground select-none">
          {label}
        </BaseMenu.GroupLabel>
      )}
      {children}
    </BaseMenu.Group>
  )
}

export function MenuItem({
  icon,
  shortcut,
  tone = 'default',
  disabled = false,
  onSelect,
  children,
}: MenuItemProps) {
  return (
    <MenuAction
      icon={icon}
      shortcut={shortcut}
      tone={tone}
      disabled={disabled}
      onSelect={onSelect}
    >
      {children}
    </MenuAction>
  )
}

export function MenuAction({
  ref,
  mark,
  description,
  current = false,
  disabledReason,
  icon,
  shortcut,
  tone = 'default',
  disabled = false,
  onSelect,
  children,
}: Omit<MenuItemProps, 'tone'> & {
  ref?: Ref<HTMLDivElement> | undefined
  mark?: ReactNode
  description?: string | undefined
  current?: boolean
  disabledReason?: string | undefined
  tone?: 'default' | 'destructive' | undefined
}) {
  // Neither the focus nor a hint reaches a disabled item, so its reason is always visible.
  const detail = disabledReason ?? description
  const id = useId()
  return (
    <BaseMenu.Item
      ref={ref}
      label={children}
      aria-labelledby={detail === undefined ? undefined : id + '-name'}
      aria-describedby={detail === undefined ? undefined : id + '-detail'}
      aria-current={current || undefined}
      disabled={disabled || disabledReason !== undefined}
      onClick={onSelect}
      className={menuItem({ tone })}
    >
      {icon !== undefined && <Glyph name={icon} size="sm" />}
      {mark !== undefined || detail !== undefined ? (
        <span className="flex min-w-0 flex-1 flex-col py-1">
          <span className="flex items-center gap-2">
            {mark}
            <span id={id + '-name'} className="min-w-0">
              {children}
            </span>
            {current && (
              <span className="ml-auto inline-flex shrink-0">
                <Check size="sm" />
              </span>
            )}
          </span>
          {detail !== undefined && (
            <span id={id + '-detail'} className="text-caption">
              {detail}
            </span>
          )}
        </span>
      ) : (
        <span className="min-w-0">{children}</span>
      )}
      {shortcut !== undefined && (
        <span className="ml-auto max-w-12 min-w-0 text-end text-caption text-muted-foreground tabular-nums">
          {shortcut}
        </span>
      )}
    </BaseMenu.Item>
  )
}

export function MenuCheckboxItem({
  checked,
  onCheckedChange,
  disabled = false,
  children,
}: MenuCheckboxItemProps) {
  return (
    <BaseMenu.CheckboxItem
      checked={checked}
      onCheckedChange={wrapCheckedChange(onCheckedChange)}
      disabled={disabled}
      className={menuItem({ tone: 'default' })}
    >
      <span className="inline-flex size-4 shrink-0 items-center justify-center">
        <BaseMenu.CheckboxItemIndicator className="inline-flex items-center justify-center">
          <Check size="sm" />
        </BaseMenu.CheckboxItemIndicator>
      </span>
      <span className="min-w-0">{children}</span>
    </BaseMenu.CheckboxItem>
  )
}

export function MenuRadioGroup({
  label,
  value,
  children,
}: MenuRadioGroupProps) {
  return (
    <BaseMenu.RadioGroup aria-label={label} value={value}>
      {children}
    </BaseMenu.RadioGroup>
  )
}

export function MenuRadioItem({
  value,
  description,
  disabled = false,
  onSelect,
  children,
}: MenuRadioItemProps) {
  const id = useId()
  const described = description !== undefined
  return (
    <BaseMenu.RadioItem
      value={value}
      label={children}
      closeOnClick
      aria-labelledby={described ? id + '-name' : undefined}
      aria-describedby={described ? id + '-detail' : undefined}
      disabled={disabled}
      onClick={onSelect}
      className={menuItem({ tone: 'default', described })}
    >
      <span
        className={
          described
            ? 'mt-0.5 inline-flex size-4 shrink-0 items-center justify-center'
            : 'inline-flex size-4 shrink-0 items-center justify-center'
        }
      >
        <BaseMenu.RadioItemIndicator className="inline-flex items-center justify-center">
          <Check size="sm" />
        </BaseMenu.RadioItemIndicator>
      </span>
      {described ? (
        <span className="flex min-w-0 flex-1 flex-col">
          <span id={id + '-name'} className="min-w-0">
            {children}
          </span>
          <span
            id={id + '-detail'}
            className="text-caption text-muted-foreground"
          >
            {description}
          </span>
        </span>
      ) : (
        <span className="min-w-0">{children}</span>
      )}
    </BaseMenu.RadioItem>
  )
}

export function MenuSeparator() {
  return <BaseMenu.Separator className="my-1 h-px bg-border" />
}
