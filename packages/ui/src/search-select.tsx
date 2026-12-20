import { ChevronDown, Search } from '@aster/ui/icons'
import { Combobox } from '@base-ui/react/combobox'
import { useRef, useState } from 'react'
import { Button } from './controls'
import { FormControl, controlBox, useRequestedFocus } from './form-control'
import { imeConfirmation } from './grid-editor'
import { usePickerFilter } from './picker-filter'
import {
  changedId,
  chosenFirst,
  selectedIds,
  disabledChoice,
  filterChoices,
  idOf,
  type Choice,
} from './picker-items'
import { PickerList, PickerInput, PickerValue } from './picker-parts'
import { PickerValues } from './picker-values'
import { popupSurface } from './popup-surface'
import { useScope } from './scope'

export type { Choice } from './picker-items'

export type SearchSelectProps = {
  focusRequest?: object | undefined
  restoreFocus?: boolean
  label: string
  labelHidden?: boolean
  placeholder: string
  size?: 'sm' | 'md'
  disabled?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  error?: string
  items: readonly Choice[]
  labels: {
    search: string
    empty: string
    searching: string
    failed: string
    clear: string
    overflowText: (hidden: number) => string
    overflowLabel: (hidden: number) => string
  }
  search?: {
    readonly local?: Choice | undefined
    readonly query: string
    readonly onQueryChange: (query: string) => void
    readonly phase: 'searching' | 'failed' | 'ready'
  }
  allowClear?: boolean
} & (
  | {
      multiple?: false
      value: Choice | null
      onValueChange: (value: Choice | null) => void
    }
  | {
      multiple: true
      value: readonly Choice[]
      onValueChange: (value: readonly Choice[]) => void
    }
)

export function SearchSelect(props: SearchSelectProps) {
  const trigger = useRequestedFocus<HTMLButtonElement>(props.focusRequest)
  const { host } = useScope()
  const { items, search, labels, label, size, placeholder } = props
  const inputRef = useRef<HTMLInputElement>(null)
  const multiple = props.multiple === true
  const selected = multiple ? props.value : props.value ? [props.value] : []
  const [open, setOpen] = useState(props.defaultOpen ?? false)
  const [localQuery, setLocalQuery] = useState('')
  const [initial, setInitial] = useState<readonly Choice[]>(selected)
  const [matches, setMatches] = useState(items)
  const phase = search?.phase ?? 'ready'
  if (phase === 'ready' && matches !== items) setMatches(items)
  const query = search?.query ?? localQuery
  const onQuery = search?.onQueryChange ?? setLocalQuery
  const ids = selected.map(idOf)
  const removable = selectedIds(ids)
  const remote = chosenFirst(
    !search
      ? filterChoices(items, query)
      : phase === 'failed'
        ? []
        : phase === 'searching'
          ? matches
          : items,
    initial,
  )
  const local = search?.local
  const results = local ? [local, ...remote] : remote
  function available(item: Choice) {
    return (
      (phase === 'ready' || item === local) && !disabledChoice(item, removable)
    )
  }
  function changeOpen(next: boolean) {
    if (next) setInitial(selected)
    setOpen(next)
    props.onOpenChange?.(next)
  }
  function finish(next: boolean) {
    if (!next && query !== '') onQuery('')
  }
  function pick(item: Choice) {
    if (props.multiple === true) {
      props.onValueChange(
        removable.has(item.id)
          ? props.value.filter((value) => value.id !== item.id)
          : [...props.value, item],
      )
    } else {
      props.onValueChange(disabledChoice(item) ? null : item)
    }
  }
  function change(
    next: string | string[] | null,
    details: Combobox.Root.ChangeEventDetails,
  ) {
    const id = changedId(next, ids)
    const item = results.find((row) => row.id === id)
    if (!item || !available(item)) {
      details.cancel()
      return
    }
    pick(item)
  }
  function pickFirst() {
    const item = results.find(available)
    if (!item) return
    pick(item)
    if (!multiple) changeOpen(false)
  }
  function clear() {
    if (props.multiple === true) {
      props.onValueChange([])
      inputRef.current?.focus({ preventScroll: true })
    } else {
      props.onValueChange(null)
      changeOpen(false)
    }
  }
  const { input, keyDown, start, end, setHighlight } = usePickerFilter(
    { query, onQuery, isImeKey: imeConfirmation, enterOnEmpty: true },
    phase !== 'ready' && local === undefined,
    pickFirst,
  )
  function key(
    event: Parameters<NonNullable<Combobox.Input.Props['onKeyDown']>>[0],
  ) {
    if (!keyDown(event) || query !== '' || event.key !== 'Backspace') return
    if (props.multiple === true && props.value.length > 0) {
      event.preventDefault()
      props.onValueChange(props.value.slice(0, -1))
    }
  }
  const first = selected.at(0)
  return (
    <FormControl
      label={label}
      labelHidden={props.labelHidden}
      error={props.error}
    >
      {({ id, labelId, invalid, description }) => (
        <Combobox.Root<string, boolean>
          id={id}
          multiple={multiple}
          open={open}
          disabled={props.disabled}
          onOpenChange={changeOpen}
          onOpenChangeComplete={finish}
          value={multiple ? ids : (first?.id ?? null)}
          onValueChange={change}
          filteredItems={results.map(idOf)}
          autoHighlight
          onItemHighlighted={setHighlight}
          inputValue={query}
          onInputValueChange={input}
        >
          <Combobox.Trigger
            ref={trigger}
            aria-labelledby={labelId}
            aria-invalid={invalid}
            aria-describedby={description}
            className={controlBox({ size, trigger: true })}
          >
            {selected.length > 1 ? (
              <PickerValues
                values={selected}
                overflowText={labels.overflowText}
                overflowLabel={labels.overflowLabel}
              />
            ) : (
              <span className="inline-flex min-w-0 flex-1 items-center gap-1">
                {first ? (
                  <PickerValue item={first} />
                ) : (
                  <span className="truncate text-placeholder">
                    {placeholder}
                  </span>
                )}
              </span>
            )}
            <ChevronDown size="sm" />
          </Combobox.Trigger>
          <Combobox.Portal container={host}>
            <Combobox.Positioner
              align="start"
              sideOffset={6}
              className="z-popover min-w-(--anchor-width)"
            >
              <Combobox.Popup
                finalFocus={props.restoreFocus}
                aria-label={label}
                initialFocus={inputRef}
                className={popupSurface({ kind: 'search' })}
              >
                <div className="relative flex h-control-md shrink-0 items-center gap-2 border-b border-border-subtle px-3">
                  <span className="flex size-5 shrink-0 items-center justify-center text-muted-foreground">
                    <Search size="sm" />
                  </span>
                  <PickerInput
                    popup
                    inputRef={inputRef}
                    label={labels.search}
                    placeholder={labels.search}
                    start={start}
                    end={end}
                    onKeyDown={key}
                    progress={
                      phase === 'searching' ? labels.searching : undefined
                    }
                  />
                </div>
                <div className="flex min-h-0 flex-col p-1">
                  <Combobox.Empty>
                    {phase !== 'searching' && (
                      <div
                        className={
                          phase === 'failed'
                            ? 'px-2 py-1 text-caption text-destructive-text'
                            : 'px-2 py-1 text-caption text-muted-foreground'
                        }
                      >
                        {phase === 'failed' ? labels.failed : labels.empty}
                      </div>
                    )}
                  </Combobox.Empty>
                  <PickerList
                    popup
                    label={label}
                    items={results}
                    removable={removable}
                  />
                  {props.allowClear === true && (
                    <div className="flex shrink-0 justify-end border-t border-border-subtle pt-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={!first}
                        onClick={clear}
                      >
                        {labels.clear}
                      </Button>
                    </div>
                  )}
                </div>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      )}
    </FormControl>
  )
}
