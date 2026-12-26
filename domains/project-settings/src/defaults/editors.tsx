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
  parseDateRange,
} from '@aster/ui'
import { useState, type ComponentType } from 'react'
import type { Field, FieldKindName } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { answersOf } from '../forms/asked'

type Range = { readonly startDate: string; readonly endDate: string }
// Numbers stay as text while a person types. Compound values can only be cleared.
export type DefaultInput =
  | string
  | boolean
  | readonly string[]
  | Range
  | { readonly rows: readonly unknown[] }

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

const textOf = (raw: unknown) => (typeof raw === 'string' ? raw : undefined)
const stringsOf = (raw: unknown): readonly string[] | undefined =>
  Array.isArray(raw) && raw.every((one) => typeof one === 'string')
    ? raw
    : undefined

function rangeOf(raw: unknown): Range | undefined {
  if (
    typeof raw === 'object' &&
    raw !== null &&
    Object.keys(raw).length === 2 &&
    'startDate' in raw &&
    typeof raw.startDate === 'string' &&
    'endDate' in raw &&
    typeof raw.endDate === 'string'
  )
    return { startDate: raw.startDate, endDate: raw.endDate }
  return undefined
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
      value={typeof input === 'boolean' ? String(input) : ''}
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

// Only a leaf can be a default. Its whole path must be enabled.
function availableOptions({ options = [] }: Field) {
  const byId = new Map(options.map((option) => [option.id, option]))
  const parents = new Set(options.map(({ parentId }) => parentId))
  return options.flatMap((option) => {
    if (parents.has(option.id)) return []
    const path = [option.label]
    let current = option
    while (current.parentId !== undefined) {
      const parent = byId.get(current.parentId)
      if (!parent || path.length >= 5 || current.disabled === true) return []
      path.unshift(parent.label)
      current = parent
    }
    return current.disabled === true
      ? []
      : [choiceOf(option.id, path.join(' / '))]
  })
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
  const items = availableOptions(field)
  if (!multiple)
    return (
      <SearchSelect
        label={field.name}
        placeholder={t('defaultNone')}
        items={items}
        labels={labels}
        value={items.find(({ id }) => input === id) ?? null}
        error={error}
        disabled={disabled}
        focusRequest={focusRequest}
        onValueChange={(choice) => {
          onChange(choice?.id)
        }}
      />
    )
  const ids = stringsOf(input) ?? []
  return (
    <SearchSelect
      multiple
      label={field.name}
      placeholder={t('defaultNone')}
      items={items}
      labels={labels}
      value={items
        .filter(({ id }) => ids.includes(id))
        .toSorted((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))}
      error={error}
      disabled={disabled}
      focusRequest={focusRequest}
      onValueChange={(chosen) => {
        onChange(chosen.length === 0 ? undefined : chosen.map(({ id }) => id))
      }}
    />
  )
}

const dateErrors = {
  invalidDateText: 'dateInvalid',
  invalidOrderText: 'dateOrder',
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
  const range = rangeOf(input)
  const { start, end } = parseDateRange(
    textOf(input) ?? range?.startDate ?? '',
    range?.endDate ?? '',
    dateErrors,
  )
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

// Count UTF-8 bytes, including four for a character outside the BMP.
function bytes(text: string) {
  let length = 0
  for (const character of text) {
    const code = character.charCodeAt(0)
    length += character.length === 2 ? 4 : code < 128 ? 1 : code < 2048 ? 2 : 3
  }
  return length
}

function textProblem(
  input: DefaultInput,
  required: boolean,
  markdown: boolean,
): Message | undefined {
  if (
    typeof input !== 'string' ||
    /\p{Cs}/u.test(input) ||
    input.includes('\0')
  )
    return 'defaultBroken'
  if (required && /^\p{White_Space}*$/u.test(input)) return 'defaultBlank'
  if (markdown) {
    if (bytes(input) > 32768 || /(?![\r\n\t])\p{Cc}/u.test(input))
      return 'defaultRichText'
  } else if (bytes(JSON.stringify(input)) > 65536) return 'defaultText'
  return undefined
}

function ipv6(host: string) {
  const tail = host.slice(host.lastIndexOf(':') + 1)
  let address = host
  if (tail.includes('.')) {
    const parts = tail.split('.')
    if (
      parts.length !== 4 ||
      parts.some(
        (part) => !/^(0|[1-9]\d{0,2})$/.test(part) || Number(part) > 255,
      )
    )
      return false
    address = host.slice(0, -tail.length) + '0:0'
  }
  const sides = address.split('::')
  const groups = sides.flatMap((side) => (side === '' ? [] : side.split(':')))
  return (
    (sides.length === 1
      ? groups.length === 8
      : sides.length === 2 && groups.length < 8) &&
    groups.every((part) => /^[\da-f]{1,4}$/i.test(part))
  )
}

function validLink(text: string) {
  if (/[\\\p{Cc}\p{White_Space}]/u.test(text)) return false
  const match =
    /^https?:\/\/(?:\[([^\]]+)\]|[^/?#:@[\]%"<>^|{}\x60]+)(?::(\d*))?(\/[^?#]*)?(?:\?[^#]*)?(?:#(.*))?$/i.exec(
      text,
    )
  if (!match) return false
  const [, address, port, path = '', fragment = ''] = match
  const badEscape = /%(?![\da-f]{2})/i
  return (
    (address === undefined || ipv6(address)) &&
    (port === undefined || Number(port) <= 65535) &&
    !badEscape.test(path) &&
    !badEscape.test(fragment)
  )
}

// Compare significant digits and decimal places so that 10e1 and 100.00 agree.
function decimalOf(text: string) {
  const match = /^-?(0|[1-9]\d*)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(text)
  if (!match) return undefined
  const [, whole = '', fraction = '', exponent = '0'] = match
  if (Math.abs(Number(exponent)) > 1024) return undefined
  const digits = (whole + fraction).replace(/^0+/, '')
  return {
    significant: digits.replace(/0+$/, ''),
    places:
      digits === '' ? 0 : digits.length - fraction.length + Number(exponent),
  }
}

function numberProblem(
  input: DefaultInput,
  percentage: boolean,
): Message | undefined {
  const invalid = percentage ? 'defaultPercentage' : 'defaultNumber'
  if (typeof input !== 'string' || input.length > 1024) return invalid
  const typed = decimalOf(input)
  const number = Number(input)
  if (!typed || !Number.isFinite(number)) return invalid
  if (percentage && (number < 0 || number > 100)) return invalid
  // JSON numbers travel through JavaScript. Never send a rounded default silently.
  const sent = decimalOf(String(number))
  return sent?.significant === typed.significant && sent.places === typed.places
    ? undefined
    : 'defaultPrecision'
}

function optionsProblem(
  input: DefaultInput,
  field: Field,
  required: boolean,
): Message | undefined {
  const ids = typeof input === 'string' ? [input] : stringsOf(input)
  const available = new Set(availableOptions(field).map(({ id }) => id))
  if (
    !ids ||
    ids.length > 100 ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !available.has(id))
  )
    return 'defaultOption'
  return required && ids.length === 0 ? 'defaultBlank' : undefined
}

function tagsProblem(
  input: DefaultInput,
  _field: Field,
  required: boolean,
): Message | undefined {
  const tags = stringsOf(input)
  if (
    !tags ||
    tags.length > 50 ||
    new Set(tags).size !== tags.length ||
    tags.some(
      (tag) =>
        tag === '' ||
        Array.from(tag).length > 64 ||
        /[\p{Cc}\p{Cs}]|^\p{White_Space}|\p{White_Space}$/u.test(tag),
    )
  )
    return 'defaultTags'
  return required && tags.length === 0 ? 'defaultBlank' : undefined
}

function dateProblem(input: DefaultInput): Message | undefined {
  if (typeof input === 'string') {
    const { start } = parseDateRange(input, '', dateErrors)
    return start && start.year > 0 ? undefined : 'dateInvalid'
  }
  const range = rangeOf(input)
  if (!range) return 'defaultBroken'
  const { start, end, error } = parseDateRange(
    range.startDate,
    range.endDate,
    dateErrors,
  )
  return start && end && start.year > 0 && error === undefined
    ? undefined
    : 'defaultRange'
}

function compoundProblem(
  input: DefaultInput,
  _field: Field,
  required: boolean,
): Message | undefined {
  if (typeof input !== 'object' || !('rows' in input)) return 'defaultBroken'
  const { rows } = input
  if (
    rows.length > 50 ||
    bytes(JSON.stringify(rows)) > 65536 ||
    rows.some((row) => {
      if (typeof row !== 'object' || !row || Array.isArray(row)) return true
      const cells = Object.values(row)
      return cells.length === 0 || cells.length > 16 || cells.includes(null)
    })
  )
    return 'defaultBroken'
  return required && rows.length === 0 ? 'defaultBlank' : undefined
}

const decimal = {
  Editor: Line,
  read: (raw: unknown) => (typeof raw === 'number' ? String(raw) : undefined),
  write: (input: DefaultInput) => Number(input),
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
  url: {
    Editor: Line,
    read: textOf,
    problem: (input) =>
      textProblem(input, false, false) ??
      (typeof input === 'string' && validLink(input)
        ? undefined
        : 'defaultUrl'),
  },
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
  boolean: {
    Editor: Flag,
    read: (raw) => (typeof raw === 'boolean' ? raw : undefined),
    problem: (input) =>
      typeof input === 'boolean' ? undefined : 'defaultBroken',
  },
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
    read: (raw) => (Array.isArray(raw) ? { rows: raw } : undefined),
    problem: compoundProblem,
    clearOnly: true,
  },
  member: undefined,
  multi_member: undefined,
  attachment: undefined,
  formula: undefined,
}

export const editorOf = (kind: FieldKindName) => editors[kind]
