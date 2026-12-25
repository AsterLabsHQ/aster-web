import { ChevronDown, Search } from '@aster/ui/icons'
import { Combobox } from '@base-ui/react/combobox'
import {
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Button } from './controls'
import {
  FormBusyContext,
  FormControl,
  controlBox,
  useRequestedFocus,
} from './form-control'
import { imeConfirmation } from './input-focus'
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
  error?: string | undefined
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
  search?:
    | {
        readonly local?: Choice | undefined
        readonly query: string
        readonly onQueryChange: (query: string) => void
        readonly phase: 'searching' | 'failed' | 'ready'
        // Why no other choice can be added.
        readonly note?: string | undefined
      }
    | undefined
  allowClear?: boolean
} & (
  | {
      multiple?: false
      onDismiss?: (() => void) | undefined
      value: Choice | null
      onValueChange: (value: Choice | null) => void
    }
  | {
      multiple: true
      value: readonly Choice[]
      onValueChange: (value: readonly Choice[]) => void
    }
)

export type SearchListProps = Pick<
  SearchSelectProps,
  'items' | 'labels' | 'label'
> & {
  onValueChange: (choice: Choice) => void
}

export function SearchList(props: SearchListProps) {
  return <SearchPicker source={props} />
}

export function SearchSelect(props: SearchSelectProps) {
  return <SearchPicker source={props} />
}

function SearchPicker({
  source,
}: {
  source: SearchListProps | SearchSelectProps
}) {
  const props = 'value' in source ? source : undefined
  const inline = !props
  const trigger = useRequestedFocus<HTMLButtonElement>(props?.focusRequest)
  const { host } = useScope()
  const busy = useContext(FormBusyContext)
  const { items, labels, label } = source
  const search = props?.search
  const inputRef = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    if (inline) inputRef.current?.focus()
  }, [inline])
  const multiple = props?.multiple === true
  const selected = multiple ? props.value : props?.value ? [props.value] : []
  const [open, setOpen] = useState(props?.defaultOpen ?? false)
  const [localQuery, setLocalQuery] = useState('')
  const [initial, setInitial] = useState<readonly Choice[]>(selected)
  const phase = search?.phase ?? 'ready'
  const query = search?.query ?? localQuery
  const onQuery = search?.onQueryChange ?? setLocalQuery
  const ids = selected.map(idOf)
  const removable = selectedIds(ids)
  const remote = chosenFirst(
    !search ? filterChoices(items, query) : phase === 'failed' ? [] : items,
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
    props?.onOpenChange?.(next)
  }
  function toggle(
    next: boolean,
    details: Combobox.Root.OpenChangeEventDetails,
  ) {
    if (inline) {
      details.allowPropagation()
      details.cancel()
      return
    }
    changeOpen(next)
    if (!next && details.reason !== 'item-press' && props.multiple !== true)
      props.onDismiss?.()
  }
  function finish(next: boolean) {
    if (!next && query !== '') onQuery('')
  }
  function pick(item: Choice) {
    if (!('value' in source)) source.onValueChange(item)
    else if (source.multiple === true) {
      source.onValueChange(
        removable.has(item.id)
          ? source.value.filter((value) => value.id !== item.id)
          : [...source.value, item],
      )
    } else {
      source.onValueChange(disabledChoice(item) ? null : item)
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
    if (!multiple && !inline) changeOpen(false)
  }
  function clear() {
    if (!props) return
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
    if (props?.multiple === true && props.value.length > 0) {
      event.preventDefault()
      props.onValueChange(props.value.slice(0, -1))
    }
  }
  const first = selected.at(0)
  const list = (
    <>
      <div
        data-search-list={inline || undefined}
        className="relative flex h-control-md shrink-0 items-center gap-2 border-b border-border-subtle px-3"
      >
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
          progress={phase === 'searching' ? labels.searching : undefined}
        />
      </div>
      <div className="flex min-h-0 flex-col p-1">
        {/* A local choice can still be there when the search fails. */}
        <output>
          {phase === 'failed' && (
            <span className="block px-2 py-1 text-caption text-destructive-text">
              {labels.failed}
            </span>
          )}
          {search?.note !== undefined && (
            <span className="block px-2 py-1 text-caption text-muted-foreground">
              {search.note}
            </span>
          )}
        </output>
        <Combobox.Empty>
          {phase === 'ready' && search?.note === undefined && (
            <div className="px-2 py-1 text-caption text-muted-foreground">
              {labels.empty}
            </div>
          )}
        </Combobox.Empty>
        <PickerList popup label={label} items={results} removable={removable} />
        {props?.allowClear === true && (
          <div className="flex shrink-0 justify-end border-t border-border-subtle pt-1">
            <Button variant="ghost" size="sm" disabled={!first} onClick={clear}>
              {labels.clear}
            </Button>
          </div>
        )}
      </div>
    </>
  )
  function picker(id?: string, control?: ReactNode) {
    return (
      <Combobox.Root<string, boolean>
        id={id}
        inline={inline}
        modal={inline ? false : undefined}
        multiple={multiple}
        open={inline || open}
        disabled={props?.disabled}
        readOnly={busy}
        onOpenChange={toggle}
        onOpenChangeComplete={finish}
        value={multiple ? ids : (first?.id ?? null)}
        onValueChange={change}
        filteredItems={results.map(idOf)}
        autoHighlight
        onItemHighlighted={setHighlight}
        inputValue={query}
        onInputValueChange={input}
      >
        {control}
        {inline ? (
          list
        ) : (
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
                {list}
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        )}
      </Combobox.Root>
    )
  }
  if (!props) return picker()
  const { size } = props
  return (
    <FormControl
      label={label}
      labelHidden={props.labelHidden}
      error={props.error}
    >
      {({ id, labelId, invalid, description }) =>
        picker(
          id,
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
                    {props.placeholder}
                  </span>
                )}
              </span>
            )}
            <ChevronDown size="sm" />
          </Combobox.Trigger>,
        )
      }
    </FormControl>
  )
}
