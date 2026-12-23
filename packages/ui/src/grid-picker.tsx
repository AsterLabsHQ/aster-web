import { Combobox } from '@base-ui/react/combobox'
import {
  useId,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { cn } from './cn'
import { ErrorMessage } from './controls'
import { type GridTextEditorProps } from './grid-editor'
import { leftEditor } from './input-focus'
import { usePickerFilter, keepOpen } from './picker-filter'
import { useScope } from './scope'
import {
  PickerList,
  PickerChip,
  PickerInput,
  RemoveButton,
} from './picker-parts'
import {
  filterChoices,
  disabledChoice,
  changedId,
  idOf,
  labelOf,
  type GridChoice as Choice,
  type GridPerson as Person,
} from './picker-items'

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

function selectedItems(props: GridPickerProps) {
  if (props.kind === 'person') return props.selected
  const choices = new Map(props.items.map((item) => [item.id, item]))
  return props.selected.flatMap((id) => choices.get(id) ?? [])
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
  const messageId = useId()
  const { labels, multiple, query, error, conflictHint, inputRef } = props
  const selected =
    props.kind === 'person' ? props.selected.map(idOf) : props.selected
  const chips = selectedItems(props)
  const results =
    props.kind === 'person' ? props.items : filterChoices(props.items, query)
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
    if (searching) return
    const changed = changedId(next, selected)
    if (changed !== undefined) pick(changed)
  }

  function pickFirst() {
    const first = results.find((item) => !disabledChoice(item))
    if (first) pick(idOf(first))
  }
  const { input, keyDown, start, end, setHighlight } = usePickerFilter(
    props,
    searching,
    pickFirst,
  )
  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    if (leftEditor(event)) props.onBlurEditor()
  }
  function handleKeyDown(
    event: Parameters<NonNullable<Combobox.Input.Props['onKeyDown']>>[0],
  ) {
    if (!keyDown(event) || query !== '') return
    const last = chips.at(-1)
    if (event.key === 'Backspace' && multiple && last !== undefined) {
      event.preventDefault()
      pick(idOf(last))
    } else if (event.key === 'Delete' && props.allowClear) {
      event.preventDefault()
      props.onClear()
    }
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
          filteredItems={results.map(idOf)}
          autoHighlight
          onItemHighlighted={setHighlight}
          inputValue={query}
          onInputValueChange={input}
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
                    <PickerInput
                      inputRef={inputRef}
                      label={props.label}
                      invalid={error !== undefined}
                      description={
                        error !== undefined || conflictHint !== undefined
                          ? messageId
                          : undefined
                      }
                      placeholder={labels.filterPlaceholder}
                      start={start}
                      end={end}
                      onKeyDown={handleKeyDown}
                      onFocus={props.onFocusEditor}
                      onBlur={handleBlur}
                      progress={
                        refreshing ? props.labels.searchingText : undefined
                      }
                    />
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
                    {chips.map((item) => (
                      <PickerChip
                        key={idOf(item)}
                        item={item}
                        label={labels.removeLabel(labelOf(item))}
                        onRemove={pick}
                      />
                    ))}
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
                <PickerList label={props.label} items={results} />
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      )}
    </>
  )
}
