import { currentDay, useLocale } from '@aster/i18n'
import { useMessages, type Message } from '@aster/i18n/project-settings'
import {
  DateField,
  Description,
  FormGroup,
  Input,
  SearchSelect,
  Select,
  Textarea,
  formatCalendarDate,
  isWeekend,
} from '@aster/ui'
import { useState, type ComponentType } from 'react'
import type { Field, FieldKindName } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { answersOf } from '../forms/asked'
import {
  availableOptions,
  compoundOf,
  compoundProblem,
  dateProblem,
  datesOf,
  flagOf,
  flagProblem,
  linkProblem,
  numberOf,
  numberProblem,
  optionIds,
  optionsProblem,
  rangeOf,
  stringsOf,
  tagsProblem,
  textOf,
  textProblem,
  type DefaultInput,
} from './values'

type Props = {
  readonly field: Field
  readonly input: DefaultInput | undefined
  readonly error: string | undefined
  readonly disabled: boolean
  readonly focusRequest: object | undefined
  readonly onChange: (value: DefaultInput | undefined) => void
}

type Editor = {
  readonly Editor: ComponentType<Props>
  // A present value that cannot be read needs an explicit change or removal.
  readonly read: (stored: unknown) => DefaultInput | undefined
  readonly problem: (
    input: DefaultInput,
    field: Field,
    required: boolean,
  ) => Message | undefined
  readonly write?: (input: DefaultInput) => number
  readonly clearOnly?: true
}

function Line({
  field,
  input,
  error,
  disabled,
  focusRequest,
  onChange,
}: Props) {
  return (
    <Input
      size="md"
      label={field.name}
      value={textOf(input) ?? ''}
      error={error}
      disabled={disabled}
      focusRequest={focusRequest}
      onChange={(text) => {
        onChange(text === '' ? undefined : text)
      }}
    />
  )
}

function Markdown({
  field,
  input,
  error,
  disabled,
  focusRequest,
  onChange,
}: Props) {
  const t = useMessages()
  return (
    <Textarea
      label={field.name}
      value={textOf(input) ?? ''}
      placeholder={t('defaultMarkdown')}
      error={error}
      disabled={disabled}
      focusRequest={focusRequest}
      onValueChange={(text) => {
        onChange(text === '' ? undefined : text)
      }}
    />
  )
}

function Tags({
  field,
  input,
  error,
  disabled,
  focusRequest,
  onChange,
}: Props) {
  const t = useMessages()
  return (
    <Textarea
      label={field.name}
      value={stringsOf(input)?.join('\n') ?? ''}
      placeholder={t('defaultTagLines')}
      error={error}
      disabled={disabled}
      focusRequest={focusRequest}
      onValueChange={(text) => {
        onChange(text === '' ? undefined : text.split('\n'))
      }}
    />
  )
}

function Flag({
  field,
  input,
  error,
  disabled,
  focusRequest,
  onChange,
}: Props) {
  const t = useMessages()
  const flags = answersOf(field, { yes: t('itemsYes'), no: t('itemsNo') })
  return (
    <Select
      label={field.name}
      value={String(flagOf(input) ?? '')}
      options={[
        { value: '', label: t('defaultNone') },
        ...flags.map(({ equals, label }) => ({ value: String(equals), label })),
      ]}
      error={error}
      disabled={disabled}
      focusRequest={focusRequest}
      onValueChange={(value) => {
        onChange(flags.find(({ equals }) => String(equals) === value)?.equals)
      }}
    />
  )
}

// A choice can disappear while the dialog is open. Keep it removable in the picker.
function pickerChoices(
  field: Field,
  input: DefaultInput | undefined,
  unavailable: string,
) {
  const items = availableOptions(field).map(({ id, label }) =>
    choiceOf(id, label),
  )
  const selected = Array.from(new Set(optionIds(input)), (id) => {
    const item = items.find((option) => option.id === id)
    if (item) return item
    const missing = { ...choiceOf(id, unavailable), disabled: true }
    items.push(missing)
    return missing
  })
  return { items, selected }
}

function Options({
  control: { field, input, error, disabled, focusRequest, onChange },
  multiple,
}: {
  readonly control: Props
  readonly multiple: boolean
}) {
  const t = useMessages()
  const labels = useSelectLabels()
  const { items, selected } = pickerChoices(
    field,
    input,
    t('defaultUnavailable'),
  )
  if (!multiple)
    return (
      <SearchSelect
        allowClear
        label={field.name}
        placeholder={t('defaultNone')}
        items={items}
        labels={labels}
        value={selected[0] ?? null}
        error={error}
        disabled={disabled}
        focusRequest={focusRequest}
        onValueChange={(choice) => {
          onChange(choice?.id)
        }}
      />
    )
  return (
    <SearchSelect
      allowClear
      multiple
      label={field.name}
      placeholder={t('defaultNone')}
      items={items}
      labels={labels}
      value={selected}
      error={error}
      disabled={disabled}
      focusRequest={focusRequest}
      onValueChange={(chosen) => {
        onChange(chosen.length === 0 ? undefined : chosen.map(({ id }) => id))
      }}
    />
  )
}

function Dates({
  control: { field, input, error, focusRequest, onChange },
  single,
}: {
  readonly control: Props
  readonly single: boolean
}) {
  const t = useMessages()
  const locale = useLocale()
  const [today] = useState(currentDay)
  const { start, end } = datesOf(input)
  return (
    <DateField
      label={field.name}
      form={{ error }}
      placeholder={t('defaultNone')}
      formatRange={(from, to) =>
        t('timelineDateRange', { start: from, end: to })
      }
      single={single}
      start={start}
      end={end}
      focusRequest={focusRequest}
      dates={{
        locale,
        weekStartsOn: locale === 'zh-CN' ? 1 : 0,
        calendar: { isNonWorking: isWeekend },
        today,
        labels: {
          startLabel: t('dateStart'),
          endLabel: t('dateEnd'),
          placeholder: t('datePlaceholder'),
          previousMonthLabel: t('datePrevious'),
          nextMonthLabel: t('dateNext'),
          clearLabel: t('dateClear'),
          invalidDateText: t('dateInvalid'),
          invalidOrderText: t('dateOrder'),
          todayLabel: t('timelineToday'),
          inRangeLabel: t('dateIncluded'),
          nonWorkingLabel: t('dateNonWorking'),
        },
      }}
      onChange={(from, to) => {
        if (!from && !to) {
          onChange(undefined)
          return
        }
        const startDate = from ? formatCalendarDate(from) : ''
        onChange(
          single
            ? startDate
            : { startDate, endDate: to ? formatCalendarDate(to) : '' },
        )
      }}
    />
  )
}

function Compound({ field, input, error }: Props) {
  const t = useMessages()
  return (
    <FormGroup label={field.name} error={error}>
      <Description>
        {input === undefined && error === undefined
          ? t('defaultNone')
          : t('defaultCompound')}
      </Description>
    </FormGroup>
  )
}

const decimal = {
  Editor: Line,
  read: numberOf,
  write: Number,
}

const editors: Readonly<Record<FieldKindName, Editor | undefined>> = {
  text: {
    Editor: Line,
    read: textOf,
    problem: (input, _, required) => textProblem(input, required, false),
  },
  rich_text: {
    Editor: Markdown,
    read: textOf,
    problem: (input, _, required) => textProblem(input, required, true),
  },
  url: { Editor: Line, read: textOf, problem: linkProblem },
  number: {
    ...decimal,
    problem: (input) => numberProblem(input, false),
  },
  percentage: {
    ...decimal,
    problem: (input) => numberProblem(input, true),
  },
  select: {
    Editor: (props) => <Options control={props} multiple={false} />,
    read: textOf,
    problem: optionsProblem,
  },
  multi_select: {
    Editor: (props) => <Options control={props} multiple />,
    read: stringsOf,
    problem: optionsProblem,
  },
  tags: { Editor: Tags, read: stringsOf, problem: tagsProblem },
  boolean: { Editor: Flag, read: flagOf, problem: flagProblem },
  date: {
    Editor: (props) => <Dates control={props} single />,
    read: textOf,
    problem: dateProblem,
  },
  date_range: {
    Editor: (props) => <Dates control={props} single={false} />,
    read: rangeOf,
    problem: dateProblem,
  },
  compound: {
    Editor: Compound,
    read: compoundOf,
    problem: compoundProblem,
    clearOnly: true,
  },
  member: undefined,
  multi_member: undefined,
  attachment: undefined,
  formula: undefined,
}

export const editorOf = (kind: FieldKindName) => editors[kind]
