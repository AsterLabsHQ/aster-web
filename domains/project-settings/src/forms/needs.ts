import type { Message } from '@aster/i18n/project-settings'
import type { Condition, Field } from '../api'
import { answersOf, type Need } from './asked'

export const allNeeds = [
  'optional',
  'always',
  'condition',
] as const satisfies readonly [Need, ...Need[]]

const texts = {
  optional: 'needOptional',
  always: 'needAlways',
  condition: 'needCondition',
} as const satisfies Record<Need, Message>
export const needText = (need: Need) => texts[need]

export const needOf = (required: boolean): Need =>
  required ? 'always' : 'optional'

// The first answer of a field, for whoever has not chosen one yet.
export function conditionOn(field: Field | undefined): Condition | undefined {
  const answer = field && answersOf(field, { yes: '', no: '' }).at(0)
  return field && answer && { fieldId: field.id, equals: answer.equals }
}

export function firstCondition(
  before: Condition | undefined,
  fields: readonly Field[],
): { readonly condition?: Condition } {
  const condition = before ?? conditionOn(fields.at(0))
  return condition ? { condition } : {}
}
