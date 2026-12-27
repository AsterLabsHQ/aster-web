import {
  DateField,
  FilterValuePair,
  Input,
  SearchSelect,
  Select,
  useChoiceSearch,
  type Choice,
  type CalendarDate,
} from '@aster/ui'
import { useState } from 'react'
import { canSendNumber } from './number-input'
import {
  type DraftCondition,
  type FilterPeriod,
  type FilterValue,
  type PeopleSource,
  type PersonChoice,
  type ViewField,
  type ViewDates,
} from './model'
import { periodKey, type PanelLabels } from './panel-labels'

type ValueProps = {
  row: DraftCondition
  label: string
  dates: ViewDates
  labels: PanelLabels
  focus: object | undefined
  closed: boolean
  onChange: (row: DraftCondition) => void
}

const periods: readonly FilterPeriod[] = [
  { kind: 'calendar', unit: 'week', offset: 0 },
  { kind: 'calendar', unit: 'week', offset: -1 },
  { kind: 'calendar', unit: 'week', offset: 1 },
  { kind: 'calendar', unit: 'month', offset: 0 },
  { kind: 'calendar', unit: 'month', offset: -1 },
  { kind: 'calendar', unit: 'month', offset: 1 },
  { kind: 'last', days: 0 },
  { kind: 'next', days: 0 },
]

function PeriodValue({ value }: { value: ValueProps }) {
  const { row, labels, label, closed, onChange } = value
  const period = row.period
  const [input, setInput] = useState(
    period && period.kind !== 'calendar' && period.days > 0
      ? String(period.days)
      : '',
  )
  function change(key: string) {
    const selected = periods.find((p) => periodKey(p) === key)
    if (!selected) return
    if (selected.kind === 'calendar') setInput('')
    const next =
      selected.kind !== 'calendar' && period && period.kind !== 'calendar'
        ? { ...selected, days: period.days }
        : selected
    onChange({ ...row, period: next })
  }
  function options() {
    return periods.map((p) => ({
      value: periodKey(p),
      label: labels.periods(periodKey(p)),
    }))
  }
  function valid(text: string) {
    return /^[1-9]\d{0,2}$/.test(text)
  }
  function changeDays(text: string) {
    if (!period || period.kind === 'calendar') return
    setInput(text)
    onChange({
      ...row,
      period: { kind: period.kind, days: valid(text) ? Number(text) : 0 },
    })
  }
  return (
    <FilterValuePair
      first={
        <Select
          labelHidden
          label={label}
          options={options()}
          defaultOpen={!!value.focus}
          value={period ? periodKey(period) : ''}
          placeholder={labels.chooseValue}
          onValueChange={change}
        />
      }
      second={
        period &&
        period.kind !== 'calendar' && (
          <Input
            size="md"
            labelHidden
            label={label}
            value={input}
            delay={{
              closed,
              validate: (text) =>
                text !== '' && !valid(text) ? labels.invalidDays : undefined,
            }}
            onChange={changeDays}
          />
        )
      }
    />
  )
}

function DateValue({ value }: { value: ValueProps }) {
  const { row, label, labels, dates, focus, onChange } = value
  const [exact, setExact] = useState(row.day?.kind === 'date')
  function changeRange(
    start: CalendarDate | undefined,
    end: CalendarDate | undefined,
  ) {
    onChange({ ...row, start, end })
  }
  function changeDay(date: CalendarDate | undefined) {
    onChange({ ...row, day: date ? { kind: 'date', date } : undefined })
  }
  function changeMode(key: string) {
    setExact(key === 'date')
    onChange({ ...row, day: key === 'today' ? { kind: 'today' } : undefined })
  }
  function modes() {
    return [
      { value: 'today', label: labels.today },
      { value: 'date', label: labels.exactDate },
    ]
  }
  if (row.operator === 'between')
    return (
      <DateField
        label={label}
        formatRange={labels.formatRange}
        focusRequest={focus}
        dates={dates}
        placeholder={labels.chooseDates}
        single={false}
        start={row.start}
        end={row.end}
        onChange={changeRange}
      />
    )
  if (row.operator === 'within') return <PeriodValue value={value} />
  function mode() {
    return exact ? 'date' : row.day ? 'today' : ''
  }
  return (
    <FilterValuePair
      first={
        <Select
          labelHidden
          label={label}
          options={modes()}
          focusRequest={focus}
          value={mode()}
          placeholder={labels.chooseValue}
          defaultOpen={!!focus}
          onValueChange={changeMode}
        />
      }
      second={
        exact && (
          <DateField
            label={label}
            formatRange={labels.formatRange}
            dates={dates}
            placeholder={labels.chooseDate}
            single
            start={row.day?.kind === 'date' ? row.day.date : undefined}
            end={undefined}
            onChange={changeDay}
          />
        )
      }
    />
  )
}

function peopleChoices(items: readonly PersonChoice[]) {
  return items
}

function meChoice(label: string): Choice {
  return { kind: 'option', id: '@me', icon: 'User', label }
}

function PeopleValue({
  value,
  people,
}: {
  value: ValueProps
  people: PeopleSource
}) {
  const { row, label, labels, focus, onChange } = value
  const [open, setOpen] = useState(!!focus)
  const [query, setQuery] = useState('')
  const { items, phase } = useChoiceSearch(
    query,
    open ? people.search : undefined,
    peopleChoices,
  )
  const me = meChoice(labels.me)
  const local = labels.me
    .toLocaleLowerCase()
    .includes(query.toLocaleLowerCase())
    ? me
    : undefined
  function selected(v: FilterValue): Choice {
    if (v.kind === 'me') return me
    const loaded = people.find(v.id)
    if (loaded) return loaded
    return (
      items.find((item) => item.id === v.id) ?? {
        kind: 'option',
        id: v.id,
        label: labels.valuePicker.searching,
      }
    )
  }
  function choose(choices: readonly Choice[]) {
    onChange({ ...row, values: choices.map(pick) })
  }
  function pick(choice: Choice): FilterValue {
    return choice.id === me.id ? { kind: 'me' } : { kind: 'id', id: choice.id }
  }
  return (
    <SearchSelect
      multiple
      labelHidden
      label={label}
      labels={labels.peoplePicker}
      focusRequest={focus}
      items={items}
      value={row.values?.map(selected) ?? []}
      placeholder={labels.chooseValue}
      defaultOpen={!!focus}
      onOpenChange={setOpen}
      search={{ local, query, onQueryChange: setQuery, phase }}
      onValueChange={choose}
    />
  )
}

export function ConditionValue(value: ValueProps & { field: ViewField }) {
  const { row, label, labels, focus, closed, onChange, field } = value
  function select(choices: readonly Choice[]) {
    onChange({ ...row, values: choices.map((c) => ({ kind: 'id', id: c.id })) })
  }
  const { type } = field
  if (!row.operator || row.operator === 'empty' || row.operator === 'notEmpty')
    return null
  switch (type.kind) {
    case 'text':
      return (
        <Input
          size="md"
          labelHidden
          label={label}
          value={row.text ?? ''}
          focusRequest={focus}
          delay={{ closed }}
          onChange={(text) => {
            onChange({ ...row, text })
          }}
        />
      )
    case 'number':
      return (
        <Input
          size="md"
          labelHidden
          label={label}
          value={row.number ?? ''}
          focusRequest={focus}
          delay={{
            closed,
            validate: (text) =>
              text !== '' && !canSendNumber(text)
                ? labels.invalidNumber
                : undefined,
          }}
          onChange={(number) => {
            onChange({ ...row, number })
          }}
        />
      )
    case 'date':
      return <DateValue value={value} />
    case 'options': {
      const selected =
        row.values?.flatMap((v) =>
          v.kind === 'id' ? type.options.filter((o) => o.id === v.id) : [],
        ) ?? []
      return (
        <SearchSelect
          multiple
          labelHidden
          label={label}
          labels={labels.valuePicker}
          focusRequest={focus}
          items={type.options}
          value={selected}
          placeholder={labels.chooseValue}
          defaultOpen={!!focus}
          onValueChange={select}
        />
      )
    }
    case 'people':
      return <PeopleValue value={value} people={type.people} />
  }
}
