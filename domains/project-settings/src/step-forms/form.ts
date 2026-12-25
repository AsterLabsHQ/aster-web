import type { Definition, Form } from '../api'
import { askedOf, fieldOf, type Asked } from '../forms/asked'
import { fitting } from '../forms/edit'
import { keyOf } from '../new-key'
import { giveSteps, stepsWith, withoutForms } from './steps'

export const stepFormIcon = 'List'

// What the server calls the purpose of a form for a step.
const purpose = { context: 'transition' }

export const stepFormsOf = ({ forms }: Definition) =>
  forms.filter((form) => form.context === purpose.context)

export type StepFormValues = {
  readonly name: string
  // Empty until somebody chooses.
  readonly typeId: string
  readonly asked: readonly Asked[]
  readonly stepIds: readonly string[]
}

export const valuesOf = (
  definition: Definition,
  form: Form | undefined,
): StepFormValues =>
  form
    ? {
        name: form.name,
        typeId: form.typeId,
        asked: form.fields.map(askedOf),
        stepIds: stepsWith(definition, form.id).map(({ id }) => id),
      }
    : { name: '', typeId: '', asked: [], stepIds: [] }

// The form as it goes into the configuration. What this dialog does not know stays.
export function formOf(
  { name, typeId, asked }: StepFormValues,
  before: Form | undefined,
  newId: () => string,
): Form {
  const id = before?.id ?? newId()
  return {
    ...(before ?? { id, key: keyOf('form', id), ...purpose }),
    name: name.trim(),
    typeId,
    fields: asked.map((one) => fieldOf(one, before)),
  }
}

// Adds the form or takes the place of the one with its id, for exactly these steps.
export function putStepForm(
  definition: Definition,
  form: Form,
  stepIds: ReadonlySet<string>,
): Definition {
  const type = definition.types.find(({ id }) => id === form.typeId)
  if (!type) return definition
  const next = fitting(form, type)
  const { forms, workflows } = definition
  return {
    ...definition,
    forms: forms.some(({ id }) => id === next.id)
      ? forms.map((one) => (one.id === next.id ? next : one))
      : [...forms, next],
    workflows: giveSteps(workflows, next.id, stepIds),
  }
}

export const dropStepForm = (
  definition: Definition,
  formId: string,
): Definition => ({
  ...definition,
  forms: definition.forms.filter(({ id }) => id !== formId),
  workflows: withoutForms(definition.workflows, new Set([formId])),
})
