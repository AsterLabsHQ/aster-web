import type { Definition, Form, ItemType } from '../api'
import { withoutForms } from '../bindings'
import { askedOf, fieldOf, type Asked } from '../forms/asked'
import { fitting } from '../forms/edit'
import { keyOf } from '../new-key'
import { freeSteps, giveSteps, stepsWith } from './steps'

export const stepFormIcon = 'List'

// What the server calls the purpose of a form for a step.
const purpose: Pick<Form, 'context'> = { context: 'transition' }

export const stepFormsOf = ({ forms }: Definition) =>
  forms.filter((form) => form.context === purpose.context)

export type StepFormValues = {
  readonly name: string
  // Empty until somebody chooses.
  readonly typeId: string
  readonly asked: readonly Asked[]
  readonly stepIds: readonly string[]
}

export function valuesOf(
  definition: Definition,
  form: Form | undefined,
): StepFormValues {
  const type = definition.types.find(({ id }) => id === form?.typeId)
  if (!form || !type) return { name: '', typeId: '', asked: [], stepIds: [] }
  return {
    name: form.name,
    typeId: form.typeId,
    asked: form.fields.map((one) => askedOf(one, type)),
    stepIds: stepsWith(definition, form.id).map(({ id }) => id),
  }
}

// The form as it goes into the configuration. What this dialog does not know stays.
export function formOf(
  { name, typeId, asked }: StepFormValues,
  before: Form | undefined,
  type: ItemType,
  newId: () => string,
): Form {
  const id = before?.id ?? newId()
  return {
    ...(before ?? { id, key: keyOf('form', id), ...purpose }),
    name: name.trim(),
    typeId,
    fields: asked.map((one) => fieldOf(one, before, type)),
  }
}

// Puts what somebody entered into the newest form of its type.
export function putStepValues(
  definition: Definition,
  before: Form | undefined,
  values: StepFormValues,
  newId: () => string,
): Definition | undefined {
  const type = definition.types.find(({ id }) => id === values.typeId)
  return (
    type &&
    putStepForm(definition, formOf(values, before, type, newId), values.stepIds)
  )
}

// Adds the form or takes the place of the one with its id, for those of the steps that are
// free. `undefined`: the type has none of its fields any more.
export function putStepForm(
  definition: Definition,
  form: Form,
  stepIds: readonly string[],
): Definition | undefined {
  const type = definition.types.find(({ id }) => id === form.typeId)
  const next = type && fitting(form, type)
  if (!next || next.fields.length === 0) return undefined
  const free = freeSteps(definition, form.typeId, form.id)
    .map(({ id }) => id)
    .filter((id) => stepIds.includes(id))
  const { forms, workflows } = definition
  return {
    ...definition,
    forms: forms.some(({ id }) => id === next.id)
      ? forms.map((one) => (one.id === next.id ? next : one))
      : [...forms, next],
    workflows: giveSteps(workflows, next.id, new Set(free)),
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
