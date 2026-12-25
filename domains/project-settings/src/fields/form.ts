import type { Definition, Field, FieldKindName, Option } from '../api'
import { usersOf } from '../bindings'
import { kindOf } from './kinds'

// What a person enters about a field.
export type FieldValues = {
  readonly name: string
  readonly kind: FieldKindName
  readonly options: readonly Option[]
  readonly helpText: string
  readonly typeIds: readonly string[]
}

export const longestName = 120
export const longestHelp = 500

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
  const types = definition.types.filter(({ disabled }) => disabled !== true)
  return {
    name: '',
    kind: 'text',
    options: [{ id: newId(), label: '' }],
    helpText: '',
    // There is nothing to choose.
    typeIds: types.length === 1 ? types.map(({ id }) => id) : [],
  }
}

export type FieldProblem = 'name' | 'options' | 'optionLong' | 'help'

export function problemsOf({
  name,
  kind,
  options,
  helpText,
}: FieldValues): ReadonlySet<FieldProblem> {
  const problems = new Set<FieldProblem>()
  if (name.trim() === '' || name.trim().length > longestName)
    problems.add('name')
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
    // Nobody types it, but formulas and the public API show it.
    key: 'field_' + id.replaceAll('-', '').slice(-8),
  }
  const help = helpText.trim()
  return {
    ...rest,
    name: name.trim(),
    kind,
    ...(help !== '' && { helpText: help }),
    ...(kindOf(kind).options === true && {
      options: options
        .map(({ id: option, label }) => ({ id: option, label: label.trim() }))
        .filter(({ label }) => label !== ''),
    }),
  }
}
