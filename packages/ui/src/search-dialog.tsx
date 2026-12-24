import { Search } from '@aster/ui/icons'
import { Autocomplete } from '@base-ui/react/autocomplete'
import { Combobox } from '@base-ui/react/combobox'
import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { useRef, type ReactNode, type RefObject } from 'react'
import { Button } from './controls'
import { focusedBeyond, imeConfirmation } from './input-focus'
import { markedParts, type TextRange } from './marked-parts'
import { followLink, type NavTarget } from './nav-target'
import { usePickerFilter } from './picker-filter'
import { PickerInput } from './picker-parts'
import { OverlayHost, useScope } from './scope'
import { DialogScrim } from './scrim'
import { useDelayedValue } from './use-delayed-value'

export type SearchDialogProps = {
  readonly open: boolean
  readonly onClose: () => void
  readonly label: string
  // Holds the opener. Without it the focus goes back to where it was.
  readonly returnFocus?: RefObject<HTMLElement | null> | undefined
  // The page takes the focus instead, once a link was followed.
  readonly page?: RefObject<HTMLElement | null> | undefined
  // A SearchResults. It starts anew each time.
  readonly children: ReactNode
}

// The search over everything, above the page.
export function SearchDialog({
  open,
  onClose,
  label,
  returnFocus,
  page,
  children,
}: SearchDialogProps) {
  const { host } = useScope()
  const layer = useRef<HTMLDivElement>(null)
  function focusPage() {
    // Left to itself, the dialog would look for a control in the page.
    const target = page?.current
    if (target && !focusedBeyond(layer.current, target)) target.focus()
    return false
  }
  return (
    <BaseDialog.Root open={open} onOpenChange={onClose}>
      <BaseDialog.Portal
        ref={layer}
        container={host}
        className="relative z-dialog"
      >
        <DialogScrim />
        <BaseDialog.Popup
          aria-label={label}
          finalFocus={page ? focusPage : returnFocus}
          className="fixed top-1/12 left-1/2 flex max-h-5/6 w-11/12 max-w-search -translate-x-1/2 flex-col overflow-hidden rounded-xl bg-popover text-body text-popover-foreground shadow-floating transition-[opacity,scale] duration-slow ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100"
        >
          <OverlayHost host={layer}>{children}</OverlayHost>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  )
}

export type SearchHit = {
  readonly id: string
  readonly to: NavTarget
  readonly mark: ReactNode
  readonly title: string
  // What matches in the title.
  readonly ranges?: readonly TextRange[]
  // Where it is.
  readonly detail?: string | undefined
  // A piece of another text that matches.
  readonly excerpt?:
    { readonly text: string; readonly ranges: readonly TextRange[] } | undefined
}

export type SearchResultsProps = {
  // Names the list.
  readonly label: string
  // Names the input and stands in it.
  readonly placeholder: string
  readonly query: string
  // Hears about the text after a short pause.
  readonly onQueryChange: (query: string) => void
  // Says that an answer is on its way. The hits from before stay meanwhile.
  readonly busy?: string | undefined
  readonly failed?:
    | {
        readonly text: string
        readonly retry: string
        readonly onRetry: () => void
      }
    | undefined
  // Stands below the hits, or in their place.
  readonly note?: string | undefined
  // Tells a screen reader how many hits there are.
  readonly summary: string
  // Those without hits do not show.
  readonly groups: readonly {
    readonly label: string
    readonly hits: readonly SearchHit[]
  }[]
}

function Marked({ text }: { text: string }) {
  return (
    <span className="rounded-xs bg-selected text-selected-foreground">
      {text}
    </span>
  )
}

function MarkedText({
  text,
  ranges = [],
}: {
  text: string
  ranges?: readonly TextRange[] | undefined
}) {
  return markedParts(text, ranges).map((part) =>
    part.marked ? <Marked key={part.at} text={part.text} /> : part.text,
  )
}

function Hit({
  hit: { id, to, mark, title, ranges, detail, excerpt },
}: {
  hit: SearchHit
}) {
  return (
    <Combobox.Item
      value={id}
      // The focus stays in the input.
      tabIndex={-1}
      render={
        <a
          href={to.href}
          onClick={followLink(to, null)}
          className="flex min-h-control-lg cursor-pointer items-center gap-2 rounded-sm px-2 py-1 select-none data-highlighted:bg-accent"
        >
          <span className="flex size-5 shrink-0 items-center justify-center text-muted-foreground">
            {mark}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate">
              <MarkedText text={title} ranges={ranges} />
            </span>
            {excerpt && (
              <span className="truncate text-caption text-muted-foreground">
                <MarkedText text={excerpt.text} ranges={excerpt.ranges} />
              </span>
            )}
          </span>
          {detail !== undefined && (
            <span className="max-w-1/3 shrink-0 truncate text-caption text-muted-foreground">
              {detail}
            </span>
          )}
        </a>
      }
    />
  )
}

// An input above the hits. The focus stays in it while the arrow keys choose one.
export function SearchResults({
  label,
  placeholder,
  query,
  onQueryChange,
  busy,
  failed,
  note,
  summary,
  groups,
}: SearchResultsProps) {
  const draft = useDelayedValue({ value: query, onValueChange: onQueryChange })
  const field = useRef<HTMLInputElement>(null)
  const filled = groups.filter(({ hits }) => hits.length > 0)
  const hits = filled.flatMap((group) => group.hits)
  // The hits still answer an earlier text.
  const stale = busy !== undefined || draft.text !== query
  function pickFirst() {
    hits.at(0)?.to.onFollow()
  }
  const { input, keyDown, start, end, setHighlight } = usePickerFilter(
    {
      query: draft.text,
      onQuery: draft.change,
      isImeKey: imeConfirmation,
    },
    stale,
    pickFirst,
  )
  function retry() {
    failed?.onRetry()
    // The button goes away.
    field.current?.focus()
  }
  function stayOpen(
    _open: boolean,
    details: Combobox.Root.OpenChangeEventDetails,
  ) {
    // Escape belongs to the dialog.
    details.allowPropagation()
    details.cancel()
  }
  return (
    <Autocomplete.Root
      inline
      open
      modal={false}
      // The server chooses the hits.
      filter={null}
      autoHighlight="always"
      filteredItems={hits.map(({ id }) => id)}
      onItemHighlighted={setHighlight}
      value={draft.text}
      onValueChange={input}
      onOpenChange={stayOpen}
    >
      <div className="relative flex h-control-xl shrink-0 items-center gap-2 border-b border-border-subtle px-4">
        <span className="flex size-5 shrink-0 items-center justify-center text-muted-foreground">
          <Search />
        </span>
        <PickerInput
          popup
          inputRef={field}
          label={placeholder}
          placeholder={placeholder}
          start={() => {
            draft.start()
            start()
          }}
          end={() => {
            draft.end()
            end()
          }}
          onKeyDown={keyDown}
          progress={busy}
        />
      </div>
      <Combobox.List
        aria-label={label}
        className={
          filled.length === 0
            ? 'hidden'
            : 'min-h-0 overflow-y-auto overscroll-contain p-2'
        }
      >
        {filled.map((group) => (
          <Combobox.Group key={group.label}>
            <Combobox.GroupLabel className="px-2 pt-2 pb-1 text-caption text-muted-foreground">
              {group.label}
            </Combobox.GroupLabel>
            {group.hits.map((hit) => (
              <Hit key={hit.id} hit={hit} />
            ))}
          </Combobox.Group>
        ))}
      </Combobox.List>
      <output className="shrink-0">
        {hits.length > 0 && !stale && (
          <span className="sr-only">{summary}</span>
        )}
        {(failed?.text ?? note) !== undefined && (
          <span className="flex items-center justify-between gap-3 border-t border-border-subtle px-4 py-3 text-caption text-muted-foreground">
            {failed?.text ?? note}
            {failed && (
              <Button variant="secondary" size="sm" onClick={retry}>
                {failed.retry}
              </Button>
            )}
          </span>
        )}
      </output>
    </Autocomplete.Root>
  )
}
