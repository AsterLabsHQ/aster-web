import type { Message } from '@aster/i18n/project-settings'
import { bytes, isWebAddress, parseDateRange } from '@aster/ui'
import type { Field } from '../api'

type Range = { readonly startDate: string; readonly endDate: string }
// Numbers stay as text while a person types. Compound values can only be cleared.
export type DefaultInput =
  | string
  | boolean
  | readonly string[]
  | Range
  | { readonly rows: readonly unknown[] }

export const textOf = (raw: unknown) =>
  typeof raw === 'string' ? raw : undefined
export const stringsOf = (raw: unknown): readonly string[] | undefined =>
  Array.isArray(raw) && raw.every((one) => typeof one === 'string')
    ? raw
    : undefined

export function rangeOf(raw: unknown): Range | undefined {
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

export function flagOf(raw: unknown) {
  return typeof raw === 'boolean' ? raw : undefined
}

export function flagProblem(input: DefaultInput): Message | undefined {
  return flagOf(input) === undefined ? 'defaultBroken' : undefined
}

export function compoundOf(raw: unknown) {
  return Array.isArray(raw) ? { rows: raw } : undefined
}

// Writes need enabled leaves. Conditions can also match a parent and can
// compare choices still present on older items.
export function availableOptions(
  { options = [] }: Field,
  purpose: 'write' | 'compare' = 'write',
) {
  const byId = new Map(options.map((option) => [option.id, option]))
  const parents = new Set(options.map(({ parentId }) => parentId))
  return options.flatMap((option) => {
    if (purpose === 'write' && parents.has(option.id)) return []
    const path = [option.label]
    let current = option
    while (current.parentId !== undefined) {
      const parent = byId.get(current.parentId)
      if (
        !parent ||
        path.length >= 5 ||
        (purpose === 'write' && current.disabled === true)
      )
        return []
      path.unshift(parent.label)
      current = parent
    }
    return purpose === 'write' && current.disabled === true
      ? []
      : [
          {
            id: option.id,
            label: path.join(' / '),
            ...(option.color && { color: option.color }),
          },
        ]
  })
}

export function textProblem(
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

export function linkProblem(input: DefaultInput): Message | undefined {
  return (
    textProblem(input, false, false) ??
    (typeof input === 'string' && isWebAddress(input)
      ? undefined
      : 'defaultUrl')
  )
}

// Expand even very small or large JSON numbers to plain decimals for the input.
const decimal = new Intl.NumberFormat('en', {
  useGrouping: false,
  maximumSignificantDigits: 21,
})

export function numberOf(raw: unknown) {
  return typeof raw === 'number' ? decimal.format(raw) : undefined
}

export function numberProblem(
  input: DefaultInput,
  percentage: boolean,
): Message | undefined {
  if (
    typeof input !== 'string' ||
    input.length > 1024 ||
    !/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(input)
  )
    return 'defaultNumber'
  const value = Number(input)
  if (!Number.isFinite(value)) return 'defaultNumber'
  if (percentage && (value < 0 || value > 100)) return 'defaultPercentage'
  const typed = input.includes('.') ? input.replace(/\.?0+$/, '') : input
  return typed === decimal.format(value) ? undefined : 'defaultPrecision'
}

export function optionIds(input: DefaultInput | undefined) {
  return typeof input === 'string' ? [input] : stringsOf(input)
}

export function optionsProblem(
  input: DefaultInput,
  field: Field,
  required: boolean,
): Message | undefined {
  const ids = optionIds(input)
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

export function tagsProblem(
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

export function datesOf(input: DefaultInput | undefined) {
  const range = rangeOf(input)
  return parseDateRange(
    textOf(input) ?? range?.startDate ?? '',
    range?.endDate ?? '',
    { invalidDateText: 'dateInvalid', invalidOrderText: 'dateOrder' },
  )
}

export function dateProblem(input: DefaultInput): Message | undefined {
  const { start, end, error } = datesOf(input)
  if (typeof input === 'string')
    return start && start.year > 0 ? undefined : 'dateInvalid'
  return start && end && start.year > 0 && error === undefined
    ? undefined
    : 'defaultRange'
}

export function compoundProblem(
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
