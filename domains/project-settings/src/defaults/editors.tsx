import { currentDay, useLocale } from '@aster/i18n'
import { useMessages, type Message } from '@aster/i18n/project-settings'
import {
  DateField,
  Description,
  FormGroup,
  Input,
  Textarea,
  formatCalendarDate,
  isWeekend,
} from '@aster/ui'
import { useState, type ComponentType } from 'react'
import type { Field, FieldKindName } from '../api'
import { Flag, Options, type ValueControl as Props } from './choices'
import {
  compoundOf,
  compoundProblem,
  dateProblem,
  datesOf,
  flagOf,
  flagProblem,
  linkProblem,
  numberOf,
  numberProblem,
  optionsProblem,
  rangeOf,
  stringsOf,
  tagsProblem,
  textOf,
  textProblem,
  type DefaultInput,
} from './values'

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

function Dates({
  control: { field, input, placeholder, error, focusRequest, onChange },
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
      placeholder={placeholder ?? t('defaultNone')}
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

// Rules use these editors too. A problem there cannot refer to a default.
export function useValueError(problem: Message | undefined, invalid: string) {
  const t = useMessages()
  if (problem === undefined) return undefined
  return problem === 'defaultBlank' ||
    problem === 'defaultBroken' ||
    problem === 'defaultOption'
    ? invalid
    : t(problem)
}
