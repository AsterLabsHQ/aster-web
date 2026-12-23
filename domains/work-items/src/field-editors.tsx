import type { GridOptionChoice } from '@aster/grid'
import { useMessages } from '@aster/i18n'
import {
  DateAnchor,
  DateRangePicker,
  GridValue,
  SearchSelect,
  formatCalendarDate,
  parseDateRange,
  useChoiceSearch,
  type Choice,
  type DateRangePickerProps,
} from '@aster/ui'
import type { PersonChoice } from '@aster/view-query'
import { useState } from 'react'
import { useDateLabels } from './dates'
import { usePickerLabels } from './picker-labels'
import type { WorkItemPeople, WorkItemsSource, WorkItemValue } from './types'
import { datesValue, idsValue, type datesOf } from './values'

export type EditorPage = Pick<WorkItemsSource, 'today' | 'calendar' | 'locale'>

type EditorProps = {
  readonly label: string
  readonly allowClear: boolean
  readonly onChange: (value: WorkItemValue | undefined) => void
  readonly onOpenChange: (open: boolean) => void
}

export function toChoice(choice: GridOptionChoice): Choice {
  return { kind: 'option', ...choice }
}

function matches(people: readonly PersonChoice[]): readonly Choice[] {
  return people
}

// Closing saves the choices, as in a table cell.
function useDraft(
  value: readonly Choice[],
  { onChange, onOpenChange }: Pick<EditorProps, 'onChange' | 'onOpenChange'>,
) {
  const [before] = useState(value)
  const [draft, setDraft] = useState(value)
  return {
    value: draft,
    onValueChange: (next: readonly Choice[]) => {
      setDraft([...next])
    },
    onOpenChange: (open: boolean) => {
      if (
        !open &&
        (draft.length !== before.length ||
          before.some(({ id }) => draft.every((one) => one.id !== id)))
      )
        onChange(idsValue(draft.map(({ id }) => id)))
      onOpenChange(open)
    },
  }
}

export function OptionsEditor({
  label,
  allowClear,
  choices,
  value,
  onChange,
  onOpenChange,
}: EditorProps & {
  readonly choices: readonly GridOptionChoice[]
  readonly value: readonly GridOptionChoice[]
}) {
  const t = useMessages()
  const { labels } = usePickerLabels()
  const draft = useDraft(value.map(toChoice), { onChange, onOpenChange })
  return (
    <SearchSelect
      defaultOpen
      multiple
      label={label}
      labelHidden
      placeholder={t('formEmpty')}
      items={choices.map(toChoice)}
      labels={labels}
      value={draft.value}
      onValueChange={draft.onValueChange}
      onOpenChange={draft.onOpenChange}
      allowClear={allowClear}
    />
  )
}

function usePeople(people: WorkItemPeople) {
  const [query, setQuery] = useState('')
  const { items, phase } = useChoiceSearch(query, people.search, matches)
  return { items, search: { query, onQueryChange: setQuery, phase } }
}

export function PersonEditor({
  label,
  allowClear,
  people,
  value,
  onChange,
  onOpenChange,
}: EditorProps & {
  readonly people: WorkItemPeople
  readonly value: PersonChoice | undefined
}) {
  const t = useMessages()
  const { directory } = usePickerLabels()
  const { items, search } = usePeople(people)
  return (
    <SearchSelect
      defaultOpen
      onOpenChange={onOpenChange}
      label={label}
      labelHidden
      placeholder={t('formEmpty')}
      items={items}
      labels={directory}
      search={search}
      value={value ?? null}
      onValueChange={(choice) => {
        onChange(idsValue(choice ? [choice.id] : []))
      }}
      allowClear={allowClear}
    />
  )
}

export function PeopleEditor({
  label,
  allowClear,
  people,
  value,
  onChange,
  onOpenChange,
}: EditorProps & {
  readonly people: WorkItemPeople
  readonly value: readonly PersonChoice[]
}) {
  const t = useMessages()
  const { directory } = usePickerLabels()
  const { items, search } = usePeople(people)
  const draft = useDraft(value, { onChange, onOpenChange })
  return (
    <SearchSelect
      defaultOpen
      multiple
      label={label}
      labelHidden
      placeholder={t('formEmpty')}
      items={items}
      labels={directory}
      search={search}
      value={draft.value}
      onValueChange={draft.onValueChange}
      onOpenChange={draft.onOpenChange}
      allowClear={allowClear}
    />
  )
}

export function DatesEditor({
  page,
  label,
  single,
  allowClear,
  value: { start, end },
  children,
  onChange,
  onClose,
}: Pick<EditorProps, 'label' | 'allowClear' | 'onChange'> & {
  readonly page: EditorPage
  readonly single: boolean
  readonly value: ReturnType<typeof datesOf>
  // The dates as the field shows them.
  readonly children: string
  readonly onClose: () => void
}) {
  const dates = useDateLabels(page.locale)
  const [anchor, setAnchor] = useState<DateRangePickerProps['anchor']>(null)
  const [opened] = useState({
    start: start ? formatCalendarDate(start) : '',
    end: end ? formatCalendarDate(end) : '',
  })
  const [draft, setDraft] = useState(opened)
  function finish(from: string, to: string) {
    const range = parseDateRange(from, to, dates.labels)
    const changed = from !== opened.start || to !== opened.end
    const next = datesValue(range)
    if (changed && range.error === undefined && (next || allowClear))
      onChange(next)
    onClose()
  }
  return (
    <>
      <DateAnchor attach={setAnchor}>
        <GridValue tone="date">{children}</GridValue>
      </DateAnchor>
      {anchor && (
        <DateRangePicker
          single={single}
          anchor={anchor}
          label={label}
          locale={dates.locale}
          weekStartsOn={dates.weekStartsOn}
          today={page.today}
          calendar={page.calendar}
          labels={dates.labels}
          startText={draft.start}
          endText={draft.end}
          allowClear={allowClear}
          returnFocus
          commitOnPick
          onChange={(from, to, commit) => {
            setDraft({ start: from, end: to })
            if (commit) finish(from, to)
          }}
          onExit={(reason) => {
            if (reason === 'escape') onClose()
            else finish(draft.start, draft.end)
          }}
        />
      )}
    </>
  )
}
