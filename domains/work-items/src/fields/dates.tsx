import { useMessages } from '@aster/i18n/work-items'
import {
  DateAnchor,
  DateField,
  DateRangePicker,
  GridValue,
  formatCalendarDate,
  parseDateRange,
  type DateRangePickerProps,
} from '@aster/ui'
import { useState } from 'react'
import { useDateLabels, useDateTexts } from '../dates'
import type { WorkItemFieldType } from '../types'
import { datesIn, datesValue } from '../values'
import {
  common,
  everything,
  ungrouped,
  type FieldControlProps,
  type FieldEditorProps,
  type FieldKind,
} from './kind'

type DatesType = Extract<WorkItemFieldType, { kind: 'date' | 'dateRange' }>

// A query names each end of a range on its own.
export function rangeFields(id: string) {
  return { start: id + '.start', end: id + '.end' }
}

function DatesEditor({
  props: { field, value, page, onChange, onClose },
  single,
}: {
  props: FieldEditorProps
  single: boolean
}) {
  const t = useMessages()
  const dates = useDateLabels(page.locale)
  const texts = useDateTexts(page.today)
  const { start, end } = datesIn(value)
  const allowClear = field.required !== true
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
        <GridValue tone="date">
          {!single
            ? texts.range(start, end)
            : start
              ? texts.date(start)
              : t('formEmpty')}
        </GridValue>
      </DateAnchor>
      {anchor && (
        <DateRangePicker
          single={single}
          anchor={anchor}
          label={field.name}
          locale={dates.locale}
          weekStartsOn={dates.weekStartsOn}
          today={page.today}
          calendar={page.calendar}
          labels={dates.labels}
          startText={draft.start}
          endText={draft.end}
          allowClear={allowClear}
          error={
            missing ? t('itemsRequired', { field: field.name }) : undefined
          }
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

function DatesControl({
  props: { field, label, error, focusRequest, value, page, onChange },
  single,
}: {
  props: FieldControlProps
  single: boolean
}) {
  const t = useMessages()
  const dates = useDateLabels(page.locale)
  const texts = useDateTexts(page.today)
  const { start, end } = datesIn(value)
  return (
    <DateField
      label={label}
      allowClear={field.required !== true}
      form={{ error }}
      focusRequest={focusRequest}
      single={single}
      placeholder={t('formEmpty')}
      formatRange={() => texts.range(start, end)}
      dates={{ ...dates, today: page.today, calendar: page.calendar }}
      start={start}
      end={end}
      onChange={(from, to) => {
        onChange(datesValue({ start: from, end: to }))
      }}
    />
  )
}

// One day, or the days from one to another.
export function datesKind(type: DatesType): FieldKind {
  const single = type.kind === 'date'
  const both = type.kind === 'dateRange' && type.open !== true
  return {
    ...common,
    icon: 'Calendar',
    place: single ? 'short' : 'row',
    display: (value, { dates }) => {
      const { start, end } = datesIn(value)
      if (!start && !end) return
      return {
        kind: 'date',
        text: single && start ? dates.date(start) : dates.range(start, end),
      }
    },
    problem: (value, field, t) => {
      const { start, end } = datesIn(value)
      if (!start && !end) return common.problem(undefined, field, t)
      return both && !(start && end) ? t('itemsBothDates') : undefined
    },
    queries: ({ id, name }, { t }) => {
      if (single)
        return [{ ...everything, id, label: name, type: { kind: 'date' } }]
      const ends = rangeFields(id)
      return [
        {
          ...ungrouped,
          id: ends.start,
          label: t('itemsRangeStart', { field: name }),
          type: { kind: 'date' },
        },
        {
          ...everything,
          id: ends.end,
          label: t('itemsRangeEnd', { field: name }),
          type: { kind: 'date' },
        },
      ]
    },
    column: {
      width: single ? 140 : 240,
      copy: (value, { dates }) => {
        const { start, end } = datesIn(value)
        if (single) return start ? formatCalendarDate(start) : ''
        return start || end ? dates.range(start, end, formatCalendarDate) : ''
      },
      edit: ({ id, required }) => ({
        kind: 'dateRange',
        ...(single && { single }),
        allowClear: required !== true,
        value: ({ values }) => datesIn(values.get(id)),
      }),
    },
    editor: (props) => <DatesEditor props={props} single={single} />,
    control: (props) => <DatesControl props={props} single={single} />,
  }
}
