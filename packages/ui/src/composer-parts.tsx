import type { IconName } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Popover as BasePopover } from '@base-ui/react/popover'
import { Toolbar } from '@base-ui/react/toolbar'
import { cva } from 'class-variance-authority'
import {
  Fragment,
  useId,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { AgentAvatar, Avatar } from './avatar'
import { useRequestedFocus } from './form-control'
import { isNativeComposing } from './grid-editor'
import { IconButton, ToolbarIcon } from './icon-button'
import { popupSurface } from './popup-surface'
import { useScope } from './scope'
import { Spinner } from './spinner'

export function ComposerLayout({
  avatar,
  note,
  actions,
  children,
}: {
  readonly avatar?: ReactNode
  readonly note?: ReactNode
  readonly actions?: ReactNode
  readonly children: ReactNode
}) {
  return (
    <div className="flex w-full min-w-0 gap-3">
      {avatar !== undefined && (
        <div className="flex h-control-lg shrink-0 items-center">{avatar}</div>
      )}
      <div className="min-w-0 flex-1">
        {children}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="min-w-0 flex-1">{note}</div>
          {actions !== undefined && (
            <div className="flex gap-2 pt-2">{actions}</div>
          )}
        </div>
      </div>
    </div>
  )
}

const note = cva('pt-1 text-caption', {
  variants: {
    tone: {
      quiet: 'text-muted-foreground',
      problem: 'text-destructive-text',
    },
  },
})

export function ComposerNote({
  id,
  tone,
  children,
}: {
  readonly id?: string
  readonly tone: 'quiet' | 'problem'
  readonly children: ReactNode
}) {
  return (
    <p id={id} className={note({ tone })}>
      {children}
    </p>
  )
}

const frame =
  'relative flex min-h-control-lg w-full min-w-0 items-end rounded-md border border-input bg-card text-left text-body-lg text-card-foreground'

function Placeholder({
  children,
  spoken = false,
}: {
  readonly children: string
  readonly spoken?: boolean
}) {
  return (
    <span
      aria-hidden={!spoken}
      data-composer-placeholder=""
      className="pointer-events-none absolute inset-x-0 top-0 truncate text-placeholder"
    >
      {children}
    </span>
  )
}

export function ComposerFrame({
  placeholder,
  action,
  children,
}: {
  // Only while there is no text.
  readonly placeholder: string | undefined
  readonly action?: ReactNode
  readonly children: ReactNode
}) {
  return (
    <div data-composer-frame="" className={frame}>
      <div className="relative max-h-60 min-w-0 flex-1 overflow-y-auto overscroll-contain">
        {placeholder !== undefined && <Placeholder>{placeholder}</Placeholder>}
        {children}
      </div>
      {action !== undefined && (
        <div className="flex h-8 shrink-0 items-center pr-1">{action}</div>
      )}
    </div>
  )
}

// Looks like the empty frame until the editor is there. The visible text names
// it, so people can say what they see.
export function ComposerStart({
  placeholder,
  busy,
  onStart,
}: {
  readonly placeholder: string
  // Names the wait after a press.
  readonly busy: string | undefined
  readonly onStart: () => void
}) {
  return (
    <BaseButton
      type="button"
      data-composer-start=""
      onClick={onStart}
      onFocus={onStart}
      className={frame}
    >
      <Placeholder spoken>{placeholder}</Placeholder>
      {busy !== undefined && (
        <span className="ml-auto flex h-8 items-center pr-2 text-muted-foreground">
          <Spinner size="sm" label={busy} />
        </span>
      )}
    </BaseButton>
  )
}

export type ComposerAnchor = {
  readonly contextElement: Element
  readonly getBoundingClientRect: () => DOMRect
}

function keepFocus(event: MouseEvent) {
  event.preventDefault()
}

// A field needs the press for its own caret.
function placeCaret(event: MouseEvent) {
  event.stopPropagation()
}

// Another window can take the focus while the field stays the active element.
// People do that to copy an address.
function left({ currentTarget, relatedTarget }: FocusEvent<HTMLElement>) {
  const { activeElement } = currentTarget.ownerDocument
  return (
    !currentTarget.contains(relatedTarget) &&
    !currentTarget.contains(activeElement)
  )
}

function Floating({
  anchor,
  kind,
  children,
}: {
  readonly anchor: ComposerAnchor
  readonly kind: 'bar' | 'mentions'
  readonly children: ReactNode
}) {
  const { host } = useScope()
  const above = kind === 'bar'
  return (
    <BasePopover.Root open>
      <BasePopover.Portal container={host}>
        <BasePopover.Positioner
          anchor={anchor}
          side={above ? 'top' : 'bottom'}
          align={above ? 'center' : 'start'}
          // Clear of the ring around a frame with one line.
          sideOffset={10}
          collisionPadding={8}
          className="z-popover"
        >
          <BasePopover.Popup
            role="presentation"
            initialFocus={false}
            finalFocus={false}
            // The focus stays where it is. WebKit gives none to a pressed button.
            onMouseDown={keepFocus}
            className={popupSurface({ kind })}
          >
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  )
}

export type ComposerFormat = {
  readonly id: string
  readonly icon: IconName
  readonly label: string
  readonly pressed: boolean
  readonly onPress: () => void
}

function FormatButton({
  format,
  focusRequest,
}: {
  readonly format: ComposerFormat
  readonly focusRequest: object | undefined
}) {
  const target = useRequestedFocus<HTMLButtonElement>(focusRequest)
  return (
    <ToolbarIcon
      icon={format.icon}
      label={format.label}
      pressed={format.pressed}
      disabled={false}
      attach={target}
      onClear={format.onPress}
    />
  )
}

export function ComposerBar({
  anchor,
  label,
  groups,
  focusRequest,
  onFocusChange,
  onLeave,
}: {
  readonly anchor: ComposerAnchor
  readonly label: string
  readonly groups: readonly (readonly ComposerFormat[])[]
  // A new object moves the focus to the first format.
  readonly focusRequest: object | undefined
  readonly onFocusChange: (inside: boolean) => void
  readonly onLeave: () => void
}) {
  function key(event: KeyboardEvent) {
    if (event.key !== 'Escape') return
    // The drawer around would close.
    event.stopPropagation()
    event.preventDefault()
    onLeave()
  }
  function enter() {
    onFocusChange(true)
  }
  function leave(event: FocusEvent<HTMLElement>) {
    if (left(event)) onFocusChange(false)
  }
  return (
    <Floating anchor={anchor} kind="bar">
      <Toolbar.Root
        aria-label={label}
        onKeyDown={key}
        onFocus={enter}
        onBlur={leave}
        className="flex items-center gap-0.5"
      >
        {groups.map((group, index) => (
          <Fragment key={index}>
            {index > 0 && (
              <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border" />
            )}
            {group.map((format, place) => (
              <FormatButton
                key={format.id}
                format={format}
                focusRequest={index + place === 0 ? focusRequest : undefined}
              />
            ))}
          </Fragment>
        ))}
      </Toolbar.Root>
    </Floating>
  )
}

const everyOpen = {}

type LinkFieldProps = {
  readonly label: string
  readonly apply: string
  readonly value: string
  // Gives the reason when the address cannot be a link.
  readonly onApply: (value: string) => string | undefined
  // `back` is false when the focus has already gone somewhere else.
  readonly onLeave: (back: boolean) => void
}

// Mounts together with the popup, so the input is there to take the focus.
function LinkField({
  label,
  apply,
  value: initial,
  onApply,
  onLeave,
}: LinkFieldProps) {
  const [value, setValue] = useState(initial)
  const [error, setError] = useState<string>()
  const errorId = useId()
  const input = useRequestedFocus<HTMLInputElement>(everyOpen)
  function change(event: ChangeEvent<HTMLInputElement>) {
    setValue(event.target.value)
    setError(undefined)
  }
  function submit() {
    setError(onApply(value))
  }
  function key(event: KeyboardEvent<HTMLElement>) {
    if (isNativeComposing(event)) return
    if (event.key !== 'Escape' && event.key !== 'Enter') return
    event.stopPropagation()
    event.preventDefault()
    if (event.key === 'Enter') submit()
    else onLeave(true)
  }
  function leave(event: FocusEvent<HTMLElement>) {
    if (left(event)) onLeave(false)
  }
  return (
    <Toolbar.Root
      aria-label={label}
      onKeyDown={key}
      onBlur={leave}
      className="w-70"
    >
      <div className="flex items-center gap-1">
        <Toolbar.Input
          ref={input}
          aria-label={label}
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={error === undefined ? undefined : errorId}
          placeholder="https://"
          onMouseDown={placeCaret}
          value={value}
          onChange={change}
          className="h-control-sm min-w-0 flex-1 rounded-sm border border-input bg-card px-2 text-body text-card-foreground placeholder:text-placeholder focus-visible:-outline-offset-2 aria-invalid:border-invalid"
        />
        <IconButton icon="Check" label={apply} onClick={submit} />
      </div>
      {error !== undefined && (
        <p
          id={errorId}
          role="alert"
          className="px-1 pt-1 text-caption text-destructive-text"
        >
          {error}
        </p>
      )}
    </Toolbar.Root>
  )
}

export function ComposerLinkField({
  anchor,
  label,
  apply,
  value,
  onApply,
  onLeave,
}: LinkFieldProps & { readonly anchor: ComposerAnchor }) {
  return (
    <Floating anchor={anchor} kind="bar">
      <LinkField
        label={label}
        apply={apply}
        value={value}
        onApply={onApply}
        onLeave={onLeave}
      />
    </Floating>
  )
}

// A block that the editor shows but does not change. `inert` keeps its links
// and scroll areas away from the pointer and the keyboard.
export function ComposerKept({ children }: { readonly children: ReactNode }) {
  return (
    <div data-composer-kept="" data-node-view-wrapper="">
      <div inert>{children}</div>
    </div>
  )
}

export type ComposerPerson = {
  readonly id: string
  readonly name: string
  readonly kind: 'member' | 'agent'
  readonly src?: string | undefined
  readonly detail?: string | undefined
}

const roles = { list: 'listbox', group: 'group', option: 'option' } as const

const option = cva(
  'flex min-h-control-md w-full cursor-pointer items-center gap-2 rounded-xs px-2 text-left text-body select-none',
  { variants: { active: { true: 'bg-accent', false: '' } } },
)

function PersonOption({
  person,
  id,
  active,
  onActive,
  onPick,
}: {
  readonly person: ComposerPerson
  readonly id: string
  readonly active: boolean
  readonly onActive: (id: string) => void
  readonly onPick: (person: ComposerPerson) => void
}) {
  const { name, kind, src, detail } = person
  function point() {
    if (!active) onActive(person.id)
  }
  function pick() {
    onPick(person)
  }
  return (
    <BaseButton
      type="button"
      id={id}
      role={roles.option}
      tabIndex={-1}
      aria-selected={active}
      onMouseMove={point}
      onClick={pick}
      className={option({ active })}
    >
      {kind === 'agent' ? (
        <AgentAvatar name={name} decorative />
      ) : (
        <Avatar memberId={person.id} name={name} src={src} decorative />
      )}
      <span className="min-w-0 truncate">{name}</span>
      {detail !== undefined && (
        <span className="ml-auto max-w-1/2 shrink-0 truncate text-caption text-muted-foreground">
          {detail}
        </span>
      )}
    </BaseButton>
  )
}

export function ComposerPeople({
  anchor,
  listId,
  label,
  groups,
  active,
  note,
  onActive,
  onPick,
}: {
  readonly anchor: ComposerAnchor
  readonly listId: string
  readonly label: string
  readonly groups: readonly {
    readonly id: string
    readonly label: string
    readonly people: readonly ComposerPerson[]
  }[]
  readonly active: string | undefined
  readonly note: string | undefined
  readonly onActive: (id: string) => void
  readonly onPick: (person: ComposerPerson) => void
}) {
  return (
    <Floating anchor={anchor} kind="mentions">
      <div id={listId} role={roles.list} aria-label={label}>
        {groups.map((group) => (
          <Fragment key={group.id}>
            <div role={roles.group} aria-labelledby={`${listId}-${group.id}`}>
              <div
                id={`${listId}-${group.id}`}
                className="px-2 pt-1.5 pb-1 text-caption text-muted-foreground"
              >
                {group.label}
              </div>
              {group.people.map((person) => (
                <PersonOption
                  key={person.id}
                  id={`${listId}-${person.id}`}
                  person={person}
                  active={person.id === active}
                  onActive={onActive}
                  onPick={onPick}
                />
              ))}
            </div>
          </Fragment>
        ))}
      </div>
      {note !== undefined && (
        <p className="px-2 py-1.5 text-caption text-muted-foreground">{note}</p>
      )}
    </Floating>
  )
}
