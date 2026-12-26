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
import { imeConfirmation, isNativeComposing } from './input-focus'
import { IconButton, ToolbarIcon } from './icon-button'
import { popupSurface } from './popup-surface'
import { useScope } from './scope'
import { SpinnerArc } from './spinner'

// The buttons below a text can start outside of what is visible.
function revealActions(actions: HTMLElement | null) {
  actions?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
}

export function ComposerLayout({
  avatar,
  reveal,
  status,
  note,
  actions,
  attached,
  children,
}: {
  readonly avatar?: ReactNode
  // Scrolls to the actions when they appear.
  readonly reveal: boolean
  // Read aloud when it changes.
  readonly status?: string | undefined
  readonly note?: ReactNode
  readonly actions?: ReactNode
  // The files that go with the text.
  readonly attached?: ReactNode
  readonly children: ReactNode
}) {
  return (
    <div className="flex w-full min-w-0 gap-3">
      {avatar !== undefined && (
        <div className="flex h-control-lg shrink-0 items-center">{avatar}</div>
      )}
      <div className="min-w-0 flex-1">
        {children}
        {attached !== undefined && <div className="pt-2">{attached}</div>}
        <output className="sr-only">{status}</output>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="min-w-0 flex-1">{note}</div>
          {actions !== undefined && (
            <div
              ref={reveal ? revealActions : undefined}
              className="flex gap-2 pt-2"
            >
              {actions}
            </div>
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
    // Read aloud as the status of the layout, or as the description of the text.
    <p id={id} aria-hidden="true" className={note({ tone })}>
      {children}
    </p>
  )
}

// A comment starts with one line. The text of an item gets room to write.
const frame = cva(
  'relative flex w-full min-w-0 rounded-md border border-input bg-card text-left text-body-lg text-card-foreground',
  {
    variants: {
      tall: { true: 'min-h-30', false: 'min-h-control-lg items-end' },
    },
  },
)
const scroll = cva(
  'relative min-w-0 flex-1 overflow-y-auto overscroll-contain',
  { variants: { tall: { true: 'max-h-120', false: 'max-h-60' } } },
)
const start = cva('flex min-w-0 flex-1', {
  variants: { tall: { true: 'items-start', false: 'items-end' } },
})
const preview = cva('min-w-0 flex-1 overflow-hidden px-3 py-1.5', {
  variants: { tall: { true: 'max-h-120', false: 'max-h-60' } },
})

function Placeholder({ children }: { readonly children: string }) {
  return (
    <span
      aria-hidden="true"
      data-composer-placeholder=""
      className="pointer-events-none absolute inset-x-0 top-0 truncate text-placeholder"
    >
      {children}
    </span>
  )
}

export function ComposerFrame({
  tall = false,
  placeholder,
  action,
  children,
}: {
  readonly tall?: boolean
  // Only while there is no text.
  readonly placeholder: string | undefined
  readonly action?: ReactNode
  readonly children: ReactNode
}) {
  return (
    <div data-composer-frame="" className={frame({ tall })}>
      <div
        data-composer-scroll={tall ? 'tall' : ''}
        className={scroll({ tall })}
      >
        {placeholder !== undefined && <Placeholder>{placeholder}</Placeholder>}
        {children}
      </div>
      {action !== undefined && (
        <div className="flex h-8 shrink-0 items-center pr-1">{action}</div>
      )}
    </div>
  )
}

// Looks like the frame until the editor is there. The button lies above, and
// its name is what people see in an empty frame.
export function ComposerStart({
  tall = false,
  placeholder,
  busy,
  action,
  children,
  onStart,
  onLeave,
}: {
  readonly tall?: boolean
  readonly placeholder: string
  readonly busy: boolean
  readonly action?: ReactNode
  // The text that is already there.
  readonly children?: ReactNode
  readonly onStart: () => void
  readonly onLeave: () => void
}) {
  function leave(event: FocusEvent<HTMLElement>) {
    if (left(event)) onLeave()
  }
  return (
    <div data-composer-start="" className={frame({ tall })}>
      <div inert className={start({ tall })}>
        {children !== undefined ? (
          <div className={preview({ tall })}>{children}</div>
        ) : (
          <Placeholder>{placeholder}</Placeholder>
        )}
        {(busy || action !== undefined) && (
          <div className="ml-auto flex h-8 min-w-8 shrink-0 items-center justify-center pr-1 text-muted-foreground">
            {busy ? <SpinnerArc size="sm" /> : action}
          </div>
        )}
      </div>
      <BaseButton
        type="button"
        aria-label={placeholder}
        onClick={onStart}
        onFocus={onStart}
        onBlur={leave}
        className="absolute inset-0 w-full rounded-md"
      />
    </div>
  )
}

export type ComposerAnchor = {
  readonly contextElement: Element
  readonly getBoundingClientRect: () => {
    readonly x: number
    readonly y: number
    readonly top: number
    readonly right: number
    readonly bottom: number
    readonly left: number
    readonly width: number
    readonly height: number
  }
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
  readonly groups: readonly {
    readonly id: string
    readonly formats: readonly ComposerFormat[]
  }[]
  // A new object moves the focus to the first format.
  readonly focusRequest: object | undefined
  readonly onFocusChange: (inside: boolean) => void
  readonly onLeave: () => void
}) {
  function key(event: KeyboardEvent) {
    if (event.key !== 'Escape' && event.key !== 'Tab') return
    // The drawer around would close, and the next stop is outside of it.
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
        className="flex flex-wrap items-center gap-0.5"
      >
        {groups.map(({ id, formats }, index) => (
          <Fragment key={id}>
            {index > 0 && (
              <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border" />
            )}
            {formats.map((format, place) => (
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
    if (isNativeComposing(event) || imeConfirmation(event)) {
      event.stopPropagation()
      return
    }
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
      className="w-70 max-w-full"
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
    <div
      data-composer-kept=""
      data-node-view-wrapper=""
      className="bg-sunken px-3 py-2"
    >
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

function reveal(option: HTMLElement | null) {
  option?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
}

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
      // The keyboard moves it out of a low list.
      ref={active ? reveal : undefined}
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
