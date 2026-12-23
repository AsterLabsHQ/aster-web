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
import { toTag } from './field-kinds'
import { usePickerLabels } from './picker-labels'
import { typedTag } from './tags'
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
  {
    label,
    allowClear,
    onChange,
    onOpenChange,
  }: Pick<EditorProps, 'label' | 'allowClear' | 'onChange' | 'onOpenChange'>,
) {
  const t = useMessages()
  const [before] = useState(value)
  const [draft, setDraft] = useState(value)
  const missing = !allowClear && draft.length === 0
  return {
    value: draft,
    error: missing ? t('itemsRequired', { field: label }) : undefined,
    onValueChange: (next: readonly Choice[]) => {
      setDraft([...next])
    },
    onOpenChange: (open: boolean) => {
      if (
        !open &&
        !missing &&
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
  const draft = useDraft(value.map(toChoice), {
    label,
    allowClear,
    onChange,
    onOpenChange,
  })
  return (
    <SearchSelect
      defaultOpen
      restoreFocus={false}
      multiple
      label={label}
      labelHidden
      placeholder={t('formEmpty')}
      items={choices.map(toChoice)}
      labels={labels}
      error={draft.error}
      value={draft.value}
      onValueChange={draft.onValueChange}
      onOpenChange={draft.onOpenChange}
      allowClear={allowClear}
    />
  )
}

export function toTags(words: readonly string[]) {
  return words.map((word) => toChoice(toTag(word)))
}

const tagNotes = { full: 'tagsFull', tooLong: 'tagsTooLong' } as const

// The words of a field, and the one that a person types.
export function useTags(
  value: readonly Choice[],
  onChange: (next: readonly Choice[]) => void,
) {
  const t = useMessages()
  const { labels } = usePickerLabels()
  const [query, setQuery] = useState('')
  const typed = typedTag(
    query,
    value.map(({ id }) => id),
  )
  const part = query.trim().toLocaleLowerCase()
  return {
    value,
    items: value.filter(({ label }) =>
      label.toLocaleLowerCase().includes(part),
    ),
    labels: { ...labels, search: t('tagsSearch'), empty: t('tagsHint') },
    search: {
      local:
        typed && 'word' in typed
          ? toChoice({ ...toTag(typed.word), label: t('tagsAdd', typed) })
          : undefined,
      query,
      onQueryChange: setQuery,
      phase: 'ready' as const,
      note:
        typed && 'problem' in typed ? t(tagNotes[typed.problem]) : undefined,
    },
    onValueChange: (next: readonly Choice[]) => {
      if (next.length > value.length) setQuery('')
      onChange(next.map(({ id }) => toChoice(toTag(id))))
    },
  }
}

export function TagsEditor({
  label,
  allowClear,
  value,
  onChange,
  onOpenChange,
}: EditorProps & { readonly value: readonly string[] }) {
  const t = useMessages()
  const draft = useDraft(toTags(value), {
    label,
    allowClear,
    onChange,
    onOpenChange,
  })
  const tags = useTags(draft.value, draft.onValueChange)
  return (
    <SearchSelect
      value={tags.value}
      items={tags.items}
      labels={tags.labels}
      search={tags.search}
      onValueChange={tags.onValueChange}
      defaultOpen
      restoreFocus={false}
      multiple
      label={label}
      labelHidden
      placeholder={t('formEmpty')}
      error={draft.error}
      onOpenChange={draft.onOpenChange}
      allowClear={allowClear}
    />
  )
}

export function usePeople(people: WorkItemPeople) {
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
      restoreFocus={false}
      onOpenChange={onOpenChange}
      label={label}
      labelHidden
      placeholder={t('formEmpty')}
      items={items}
      labels={directory}
      search={search}
      value={value ?? null}
      onValueChange={(choice) => {
        if ((choice || allowClear) && choice?.id !== value?.id)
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
  const draft = useDraft(value, {
    label,
    allowClear,
    onChange,
    onOpenChange,
  })
  return (
    <SearchSelect
      defaultOpen
      restoreFocus={false}
      multiple
      label={label}
      labelHidden
      placeholder={t('formEmpty')}
      items={items}
      labels={directory}
      search={search}
      error={draft.error}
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
  const t = useMessages()
  const dates = useDateLabels(page.locale)
  const [anchor, setAnchor] = useState<DateRangePickerProps['anchor']>(null)
  const [opened] = useState({
    start: start ? formatCalendarDate(start) : '',
    end: end ? formatCalendarDate(end) : '',
  })
  const [draft, setDraft] = useState(opened)
  const missing = !allowClear && draft.start === '' && draft.end === ''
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
          error={missing ? t('itemsRequired', { field: label }) : undefined}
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
