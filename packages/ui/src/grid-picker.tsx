import type { OptionHue } from '@aster/tokens'
import { Check, X } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Combobox } from '@base-ui/react/combobox'
import {
  Fragment,
  useId,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { AgentAvatar, Avatar } from './avatar'
import { cn } from './cn'
import { ErrorMessage } from './controls'
import {
  isNativeComposing,
  leftEditor,
  type GridTextEditorProps,
} from './grid-editor'
import { useScope } from './scope'
import { Spinner } from './spinner'
import { Tag } from './tag'

type Choice = {
  id: string
  label: string
  hue: OptionHue
  variant?: 'subtle' | 'solid' | undefined
  disabled?: boolean | undefined
}

type Person = {
  memberId: string
  name: string
  agent?: boolean | undefined
  src?: string | undefined
}

type Labels = {
  filterPlaceholder: string
  emptyResultsText: string
  clearLabel: string
  removeLabel: (label: string) => string
}

type GridPickerProps = Pick<
  GridTextEditorProps,
  | 'label'
  | 'error'
  | 'conflictHint'
  | 'inputRef'
  | 'onEditorKey'
  | 'onFocusEditor'
  | 'onBlurEditor'
> & {
  multiple: boolean
  allowClear: boolean
  query: string
  labels: Labels
  onQuery: (query: string) => void
  onClear: () => void
  isImeKey: (event: KeyboardEvent<HTMLElement>) => boolean
  anchor: HTMLElement | null
  anchorRef: (node: HTMLElement | null) => void
  boundary: HTMLElement | null
  hidden: boolean
} & (
    | {
        kind: 'options'
        items: readonly Choice[]
        selected: readonly string[]
        onPick: (id: string) => void
      }
    | {
        kind: 'person'
        items: readonly Person[]
        selected: readonly Person[]
        phase: 'searching' | 'failed' | 'ready'
        labels: Labels & { searchingText: string; searchErrorText: string }
        onPick: (person: Person) => void
      }
  )

function idOf(item: Choice | Person) {
  return 'memberId' in item ? item.memberId : item.id
}

function labelOf(item: Choice | Person) {
  return 'memberId' in item ? item.name : item.label
}

function PickerValue({ item }: { item: Choice | Person }) {
  if ('memberId' in item)
    return (
      <>
        {item.agent === true ? (
          <AgentAvatar name={item.name} decorative />
        ) : (
          <Avatar
            memberId={item.memberId}
            name={item.name}
            src={item.src}
            decorative
          />
        )}
        <span className="min-w-0 truncate">{item.name}</span>
      </>
    )
  return (
    <Tag hue={item.hue} variant={item.variant}>
      {item.label}
    </Tag>
  )
}

function RemoveButton({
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

function selectedItems(props: GridPickerProps) {
  if (props.kind === 'person') return props.selected
  const choices = new Map(props.items.map((item) => [item.id, item]))
  return props.selected.flatMap((id) => choices.get(id) ?? [])
}

function keepOpen(
  _open: boolean,
  details: Combobox.Root.OpenChangeEventDetails,
) {
  details.cancel()
}

export function GridPickerAnchor({
  anchorRef,
}: Pick<GridPickerProps, 'anchorRef'>) {
  return (
    <span className="pointer-events-none absolute inset-0" ref={anchorRef} />
  )
}

export function GridPicker(props: GridPickerProps) {
  const { host } = useScope()
  const { anchor, anchorRef } = props
  const [composing, setComposing] = useState(false)
  const [highlight, setHighlight] = useState<string>()
  const messageId = useId()
  const { labels, multiple, query, error, conflictHint, inputRef } = props
  const selected =
    props.kind === 'person' ? props.selected.map(idOf) : props.selected
  const chips = selectedItems(props)
  const normalizedQuery = query.toLocaleLowerCase()
  const results =
    props.kind === 'person'
      ? props.items
      : props.items.filter((item) =>
          item.label.toLocaleLowerCase().includes(normalizedQuery),
        )
  const searching = props.kind === 'person' && props.phase === 'searching'
  const failed = props.kind === 'person' && props.phase === 'failed'
  // Earlier matches stay in place during a search, so progress must not push them down.
  const refreshing = searching && results.length > 0
  function emptyText() {
    if (searching) return props.labels.searchingText
    if (failed) return props.labels.searchErrorText
    return labels.emptyResultsText
  }

  function pick(id: string) {
    if (props.kind === 'options') props.onPick(id)
    else {
      const person =
        props.selected.find((item) => item.memberId === id) ??
        props.items.find((item) => item.memberId === id)
      if (person) props.onPick(person)
    }
  }

  function handleValueChange(next: string | string[] | null) {
    if (next === null) return
    if (typeof next === 'string') {
      pick(next)
      return
    }
    const changed =
      next.length > selected.length
        ? next.at(-1)
        : selected.find((id) => !next.includes(id))
    if (changed !== undefined) pick(changed)
  }

  function handleInput(
    next: string,
    details: Combobox.Root.ChangeEventDetails,
  ) {
    if (details.reason === 'input-change') props.onQuery(next)
  }
  function startComposition() {
    setComposing(true)
  }
  function endComposition() {
    setComposing(false)
  }
  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    if (leftEditor(event)) props.onBlurEditor()
  }
  function handleKeyDown(
    event: Parameters<NonNullable<Combobox.Input.Props['onKeyDown']>>[0],
  ) {
    event.stopPropagation()
    const ime = composing || isNativeComposing(event) || props.isImeKey(event)
    const filtering = query.trim() !== ''
    const selecting =
      event.key === 'Enter' && (filtering || highlight !== undefined)
    props.onEditorKey(event, ime || selecting)
    if (ime || event.defaultPrevented) {
      event.preventBaseUIHandler()
      return
    }
    if (selecting && filtering && (searching || highlight === undefined)) {
      event.preventDefault()
      event.preventBaseUIHandler()
      const first = results.find(
        (item) => !('disabled' in item && item.disabled === true),
      )
      // Never pick an earlier match while the current search is still running.
      if (!searching && first) pick(idOf(first))
      return
    }
    if (query !== '') return
    const last = chips.at(-1)
    if (event.key === 'Backspace' && multiple && last !== undefined) {
      event.preventDefault()
      pick(idOf(last))
    } else if (event.key === 'Delete' && props.allowClear) {
      event.preventDefault()
      props.onClear()
    }
  }

  function renderChip(item: Choice | Person) {
    function remove() {
      pick(idOf(item))
    }
    return (
      <Fragment key={idOf(item)}>
        <span className="inline-flex max-w-full items-center gap-1 rounded-sm bg-muted pl-1 text-caption">
          <PickerValue item={item} />
          <RemoveButton
            label={labels.removeLabel(labelOf(item))}
            onRemove={remove}
          />
        </span>
      </Fragment>
    )
  }
  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    event.stopPropagation()
    if (event.target !== inputRef.current) {
      event.preventDefault()
      inputRef.current?.focus({ preventScroll: true })
    }
  }

  return (
    <>
      <GridPickerAnchor anchorRef={anchorRef} />
      {anchor && props.boundary && (
        <Combobox.Root<string, boolean>
          open
          modal={false}
          onOpenChange={keepOpen}
          multiple={multiple}
          value={multiple ? selected : (selected.at(0) ?? null)}
          onValueChange={handleValueChange}
          autoHighlight
          onItemHighlighted={setHighlight}
          inputValue={query}
          onInputValueChange={handleInput}
        >
          <Combobox.Portal container={host}>
            <Combobox.Positioner
              anchor={anchor}
              align="start"
              collisionBoundary={props.boundary}
              sideOffset={4}
              className={cn(
                'z-popover',
                props.hidden && 'pointer-events-none opacity-0',
              )}
            >
              <Combobox.Popup
                aria-label={props.label}
                initialFocus={inputRef}
                finalFocus={false}
                onPointerDown={handlePointerDown}
                className="flex max-h-(--available-height) w-72 max-w-(--available-width) origin-(--transform-origin) flex-col gap-2 overflow-auto rounded-md bg-popover p-2 text-body text-popover-foreground shadow-overlay transition-[opacity,scale] duration-base ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100"
              >
                <div className="flex shrink-0 items-center gap-1">
                  <div className="relative min-w-0 grow">
                    <Combobox.Input
                      ref={inputRef}
                      aria-label={props.label}
                      aria-invalid={error !== undefined ? true : undefined}
                      aria-describedby={
                        error !== undefined || conflictHint !== undefined
                          ? messageId
                          : undefined
                      }
                      placeholder={labels.filterPlaceholder}
                      onCompositionStart={startComposition}
                      onCompositionEnd={endComposition}
                      onKeyDown={handleKeyDown}
                      onFocus={props.onFocusEditor}
                      onBlur={handleBlur}
                      className="h-control-md w-full rounded-sm border border-input bg-card pr-8 pl-2 text-card-foreground placeholder:text-placeholder aria-invalid:border-invalid"
                    />
                    {refreshing && (
                      <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-muted-foreground">
                        <Spinner size="sm" label={props.labels.searchingText} />
                      </span>
                    )}
                  </div>
                  {props.allowClear && selected.length > 0 && (
                    <RemoveButton
                      label={labels.clearLabel}
                      onRemove={props.onClear}
                    />
                  )}
                </div>
                {error !== undefined ? (
                  <div className="text-caption">
                    <ErrorMessage id={messageId}>{error}</ErrorMessage>
                  </div>
                ) : (
                  conflictHint !== undefined && (
                    <output className="rounded-xs bg-warning-subtle px-2 py-1 text-caption font-medium text-warning-text">
                      <span id={messageId}>{conflictHint}</span>
                    </output>
                  )
                )}
                {multiple && chips.length > 0 && (
                  <div className="flex max-h-24 shrink-0 flex-wrap gap-1 overflow-auto">
                    {chips.map(renderChip)}
                  </div>
                )}
                {results.length === 0 && (
                  <output
                    className={cn(
                      'px-2 py-1 text-caption',
                      failed
                        ? 'text-destructive-text'
                        : 'text-muted-foreground',
                    )}
                  >
                    {emptyText()}
                  </output>
                )}
                <Combobox.List
                  aria-label={props.label}
                  className={cn(
                    'overflow-auto',
                    results.length === 0 && 'hidden',
                  )}
                >
                  {results.map((item) => (
                    <Combobox.Item
                      key={idOf(item)}
                      value={idOf(item)}
                      disabled={'disabled' in item && item.disabled === true}
                      className="flex min-h-control-md cursor-pointer items-center gap-2 rounded-xs px-2 select-none data-disabled:cursor-not-allowed data-disabled:opacity-60 data-highlighted:bg-accent"
                    >
                      <PickerValue item={item} />
                      <Combobox.ItemIndicator className="ml-auto">
                        <Check size="sm" />
                      </Combobox.ItemIndicator>
                    </Combobox.Item>
                  ))}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      )}
    </>
  )
}
