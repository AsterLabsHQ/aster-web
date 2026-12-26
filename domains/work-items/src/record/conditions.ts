import type { FieldCondition, FieldRules } from './api'

// Reads the rules of a form. `valueOf` tells what a field holds, as the server compares it.
export function rulesOn(
  valueOf: (fieldId: string) => boolean | string | undefined,
) {
  const met = (condition: FieldCondition | undefined) =>
    condition !== undefined && valueOf(condition.fieldId) === condition.equals
  return {
    met,
    // Nobody sees it in the form, and it is not required then.
    hidden: ({ visibleWhen }: FieldRules) =>
      visibleWhen !== undefined && !met(visibleWhen),
    locked: ({ readOnlyWhen }: FieldRules) => met(readOnlyWhen),
    needed: ({
      required,
      requiredWhen,
    }: FieldRules & { readonly required?: boolean }) =>
      required === true || met(requiredWhen),
  }
}
