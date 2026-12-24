import { useMessages } from '@aster/i18n'
import { useState } from 'react'
import { useFieldTexts } from './field-kinds'
import type { WorkItemField, WorkItemValue } from './types'
import {
  changedValues,
  editedValues,
  withEdit,
  type FieldValues,
} from './values'

// What a person writes into the fields of a form, and what is still wrong with it.
export function useFieldForm(
  // What the fields have before anybody changes them.
  before: FieldValues = new Map(),
  // What is in one field can change what the others ask for.
  fieldsFor: (values: FieldValues) => readonly WorkItemField[],
) {
  const t = useMessages()
  const { validate } = useFieldTexts()
  const [edits, setEdits] = useState<FieldValues>(new Map())
  // The fields show what is wrong only after the first attempt.
  const [tried, setTried] = useState(false)
  // The first field that is wrong. The dialog itself starts at the first field.
  const [focus, setFocus] = useState<{ id: string }>()
  const values = editedValues(before, edits)
  const fields = fieldsFor(values)
  function check(field: WorkItemField) {
    const value = values.get(field.id)
    if (value?.kind === 'text') return validate(field)(value.text)
    if (!value)
      return field.required === true
        ? t('itemsRequired', { field: field.name })
        : undefined
    return field.type.kind === 'dateRange' &&
      field.type.open !== true &&
      value.kind === 'dates' &&
      !(value.start && value.end)
      ? t('itemsBothDates')
      : undefined
  }
  return {
    fields,
    values,
    edits,
    change: (id: string, value: WorkItemValue | undefined) => {
      setEdits(withEdit(before, edits, id, value))
    },
    errorOf: (field: WorkItemField) => (tried ? check(field) : undefined),
    focusOf: ({ id }: WorkItemField) => (focus?.id === id ? focus : undefined),
    // Whether the form can go. If not, the focus moves to the first field that is wrong.
    accept: () => {
      setTried(true)
      const wrong = fields.find((field) => check(field) !== undefined)
      if (wrong) setFocus({ id: wrong.id })
      return !wrong
    },
    changed: () => changedValues(fields, before, edits),
    // Starts again, with nothing written.
    clear: () => {
      setEdits(new Map())
      setTried(false)
    },
  }
}
