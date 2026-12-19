import type { OptionHue } from '@aster/tokens'
import { Combobox } from '@base-ui/react/combobox'
import {
  useId,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { keepOpen, usePickerFilter } from './picker-filter'
import { Spinner } from './spinner'
import { Tag } from './tag'
import { TabPanel } from './tabs'
import { cn } from './cn'

type Candidate = {
  readonly barId: string
  readonly title: string
  readonly typeLabel: string
  readonly typeHue: OptionHue
  readonly disabledReason?: string | undefined
}

type PickCandidate = (barId: string, focusVisible: boolean) => void
function CandidateOption({
  item,
  onPick,
}: {
  item: Candidate
  onPick: PickCandidate
}) {
  function pick(event: MouseEvent<HTMLElement>) {
    if (item.disabledReason === undefined)
      onPick(item.barId, event.detail === 0)
  }
  const name = useId()
  const reason = useId()
  return (
    <Combobox.Item
      value={item.barId}
      onClick={pick}
      disabled={item.disabledReason !== undefined}
      aria-labelledby={name}
      aria-describedby={item.disabledReason !== undefined ? reason : undefined}
      className="flex w-full cursor-pointer flex-col gap-1 rounded-sm px-2 py-1.5 text-left text-body select-none data-disabled:cursor-not-allowed data-disabled:text-muted-foreground data-highlighted:bg-accent"
    >
      <span id={name} className="flex w-full min-w-0 items-center gap-2">
        <Tag hue={item.typeHue}>{item.typeLabel}</Tag>
        <span className="min-w-0 grow wrap-anywhere">{item.title}</span>
      </span>
      {item.disabledReason !== undefined && (
        <span id={reason} className="text-caption text-muted-foreground">
          {item.disabledReason}
        </span>
      )}
    </Combobox.Item>
  )
}
export function TimelineCandidates({
  items,
  phase,
  labels,
  query,
  onQuery,
  isImeKey,
  onPick,
  kind,
  children,
}: {
  items: readonly Candidate[]
  phase: 'searching' | 'ready' | 'failed'
  labels: {
    searchErrorText: string
    noResultsText: string
    searchingText: string
    searchLabel: string
  }
  query: string
  onQuery: (value: string) => void
  isImeKey: (event: KeyboardEvent<HTMLElement>) => boolean
  onPick: PickCandidate
  kind: string
  children: ReactNode
}) {
  const inputId = useId()
  const searching = phase === 'searching'
  const failed = phase === 'failed'
  function pickFirst() {
    const first = items.find((item) => item.disabledReason === undefined)
    if (first) select(first.barId, true)
  }
  const { input, keyDown, start, end, setHighlight } = usePickerFilter(
    { query, onQuery, isImeKey },
    searching,
    pickFirst,
  )
  function select(id: string, focusVisible: boolean) {
    if (phase === 'ready') onPick(id, focusVisible)
  }
  return (
    <Combobox.Root<string>
      inline
      open
      modal={false}
      onOpenChange={keepOpen}
      value={null}
      filteredItems={items.map((item) => item.barId)}
      autoHighlight
      onItemHighlighted={setHighlight}
      inputValue={query}
      onInputValueChange={input}
    >
      <div className="flex flex-col items-start gap-2 text-body">
        <label htmlFor={inputId} className="font-medium">
          {labels.searchLabel}
        </label>
        <div className="relative w-full">
          <Combobox.Input
            id={inputId}
            onCompositionStart={start}
            onCompositionEnd={end}
            onKeyDown={keyDown}
            className="h-control-lg w-full rounded-sm border border-input bg-card pr-8 pl-3 text-card-foreground"
          />
          {searching && (
            <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-muted-foreground">
              <Spinner label={labels.searchingText} size="sm" />
            </span>
          )}
        </div>
        {children}
        <div className="w-full">
          <TabPanel value={kind} focusable={false}>
            {items.length === 0 && !searching && (
              <output
                className={cn(
                  'mt-2 block px-2 py-1 text-caption',
                  failed ? 'text-destructive-text' : 'text-muted-foreground',
                )}
              >
                {failed ? labels.searchErrorText : labels.noResultsText}
              </output>
            )}
            <Combobox.List
              aria-label={labels.searchLabel}
              className="max-h-60 overflow-auto"
            >
              {items.map((item) => (
                <CandidateOption key={item.barId} item={item} onPick={select} />
              ))}
            </Combobox.List>
          </TabPanel>
        </div>
      </div>
    </Combobox.Root>
  )
}
