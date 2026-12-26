import type { Definition, Field, FieldKindName, Option } from '../api'
import { usersOf } from '../bindings'
import { longestName } from '../limits'
import { keyOf } from '../new-key'
import { kindOf } from './kinds'

// What a person enters about a field.
export type FieldValues = {
  readonly name: string
  readonly kind: FieldKindName
  readonly options: readonly Option[]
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
      name: field.name,
      kind: field.kind,
      options: field.options ?? [],
      helpText: field.helpText ?? '',
      typeIds: usersOf(definition, field.id).map(({ id }) => id),
    }
  const active = definition.types.filter(({ disabled }) => disabled !== true)
  const only = active.length === 1 ? active.at(0) : undefined
  return {
    name: '',
    kind: 'text',
    options: [{ id: newId(), label: '' }],
    helpText: '',
    typeIds:
      only && only.fieldBindings.length < mostFieldsPerType ? [only.id] : [],
  }
}

export type FieldProblem = 'options' | 'optionLong' | 'help'

export function problemsOf({
  kind,
  options,
  helpText,
}: FieldValues): ReadonlySet<FieldProblem> {
  const problems = new Set<FieldProblem>()
  if (helpText.trim().length > longestHelp) problems.add('help')
  if (kindOf(kind).options === true) {
    const labels = options.map(({ label }) => label.trim())
    if (labels.every((label) => label === '')) problems.add('options')
    else if (labels.some((label) => label.length > longestName))
      problems.add('optionLong')
  }
  return problems
}

// The field as it goes into the configuration. What this form does not know stays.
export function fieldOf(
  { name, kind, options, helpText }: FieldValues,
  before: Field | undefined,
  newId: () => string,
): Field {
  const id = before?.id ?? newId()
  const {
    helpText: _help,
    options: _options,
    ...rest
  } = before ?? {
    id,
    key: keyOf('field', id),
  }
  const help = helpText.trim()
  return {
    ...rest,
    name: name.trim(),
    kind,
    ...(help !== '' && { helpText: help }),
    ...(kindOf(kind).options === true && {
      options: options
        .map(({ id: option, label }) => ({
          ...before?.options?.find((one) => one.id === option),
          id: option,
          label: label.trim(),
        }))
        .filter(({ label }) => label !== ''),
    }),
  }
}
