import type { NumberFormat } from '@aster/platform'
import type { Child, Definition, Field, FieldKindName, Option } from '../api'
import { usersOf } from '../bindings'
import { sameList, savedColor, savedColors, withColor } from '../colors'
import { longestName } from '../limits'
import { keyOf } from '../new-key'
import { hasNumberFormat, kindOf } from './kinds'
import { invalidUnit, savedFormat } from './number-format'

// What a person enters about a field.
export type FieldValues = {
  readonly opened?: Field
  readonly name: string
  readonly kind: FieldKindName
  readonly options: readonly Option[]
  readonly numberFormat?: NumberFormat
  readonly children: readonly Child[]
  readonly helpText: string
  readonly typeIds: readonly string[]
}

export const longestHelp = 500
const mostFieldsPerType = 80

export function valuesOf(
  definition: Definition,
  field: Field | undefined,
  newId: () => string,
): FieldValues {
  if (field)
    return {
      opened: field,
      name: field.name,
      kind: field.kind,
      options: field.options ?? [],
      ...(field.numberFormat && { numberFormat: field.numberFormat }),
      children: field.children ?? [],
      helpText: field.helpText ?? '',
      typeIds: usersOf(definition, field.id).map(({ id }) => id),
    }
  const active = definition.types.filter(({ disabled }) => disabled !== true)
  const only = active.length === 1 ? active.at(0) : undefined
  return {
    name: '',
    kind: 'text',
    options: [{ id: newId(), label: '' }],
    children: [],
    helpText: '',
    typeIds:
      only && only.fieldBindings.length < mostFieldsPerType ? [only.id] : [],
  }
}

export type FieldProblem =
  'options' | 'optionName' | 'optionLong' | 'help' | 'unit'

export function problemsOf({
  kind,
  opened,
  options,
  numberFormat,
  children,
  helpText,
}: FieldValues): ReadonlySet<FieldProblem> {
  const problems = new Set<FieldProblem>()
  if (helpText.trim().length > longestHelp) problems.add('help')
  if (
    (hasNumberFormat(kind, opened?.formula) && invalidUnit(numberFormat)) ||
    children.some(
      (child) => hasNumberFormat(child.kind) && invalidUnit(child.numberFormat),
    )
  )
    problems.add('unit')
  if (kindOf(kind).options === true) {
    const labels = options.map(({ label }) => label.trim())
    if (labels.every((label) => label === '')) problems.add('options')
    else if (
      options.some(
        ({ id, label, color }) =>
          !label.trim() &&
          (color !== undefined ||
            opened?.options?.some((one) => one.id === id) === true),
      )
    )
      problems.add('optionName')
    else if (labels.some((label) => Array.from(label).length > longestName))
      problems.add('optionLong')
  }
  return problems
}

// A choice removed since the dialog opened cannot be recreated by a color edit.
export function sameFields(
  opened: Field | undefined,
  current: Field | undefined,
) {
  const children = opened?.children ?? []
  return (
    opened?.kind === current?.kind &&
    opened?.formula?.resultKind === current?.formula?.resultKind &&
    sameList(opened?.options, current?.options) &&
    children.length === (current?.children?.length ?? 0) &&
    children.every((child) => {
      const latest = current?.children?.find(({ id }) => id === child.id)
      return (
        child.kind === latest?.kind && sameList(child.options, latest.options)
      )
    })
  )
}

function childOf(values: FieldValues, current: Child): Child {
  const opened = values.opened?.children?.find(({ id }) => id === current.id)
  const child = values.children.find(({ id }) => id === current.id)
  if (!child) return current
  if (hasNumberFormat(current.kind)) {
    const { numberFormat, ...rest } = current
    return {
      ...rest,
      ...savedFormat(opened?.numberFormat, child.numberFormat, numberFormat),
    }
  }
  if (!current.options || !child.options) return current
  return {
    ...current,
    options: savedColors(opened?.options, child.options, current.options),
  }
}

// The field as it goes into the configuration. What this form does not know stays.
export function fieldOf(
  values: FieldValues,
  before: Field | undefined,
  newId: () => string,
): Field {
  const { name, kind, options, helpText, opened, numberFormat } = values
  const id = before?.id ?? newId()
  const {
    helpText: _help,
    options: _options,
    numberFormat: _format,
    ...rest
  } = before ?? {
    id,
    key: keyOf('field', id),
  }
  const help =
    before && helpText === (opened?.helpText ?? '')
      ? (before.helpText ?? '')
      : helpText.trim()
  return {
    ...rest,
    name: before && opened?.name === name ? before.name : name.trim(),
    kind,
    ...(help !== '' && { helpText: help }),
    ...(hasNumberFormat(kind, before?.formula) &&
      savedFormat(opened?.numberFormat, numberFormat, before?.numberFormat)),
    ...(before?.children && {
      children: before.children.map((child) => childOf(values, child)),
    }),
    ...(kindOf(kind).options === true && {
      options: options
        .map((option) => {
          const current = before?.options?.find((one) => one.id === option.id)
          const original = opened?.options?.find((one) => one.id === option.id)
          return {
            ...withColor(
              current ?? option,
              savedColor(original, option, current),
            ),
            label:
              current && original?.label === option.label
                ? current.label
                : option.label.trim(),
          }
        })
        .filter(({ label }) => label !== ''),
    }),
  }
}
