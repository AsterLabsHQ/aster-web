import { useMessages } from '@aster/i18n/work-items'
import { useState } from 'react'
import { changedValues, kindOf } from './fields'
import type { WorkItemField, WorkItemValue } from './types'
import { settleEdits, withEdit, type FieldValues } from './values'

const emptyValues: FieldValues = new Map()

// What a person writes into the fields of a form, and what is still wrong with it.
export function useFieldForm(
  // What the fields have before anybody changes them.
  before: FieldValues = emptyValues,
  // What is in one field can change what the others ask for.
  fieldsFor: (values: FieldValues) => readonly WorkItemField[],
) {
  const t = useMessages()
  const [edits, setEdits] = useState<FieldValues>(new Map())
  // The fields show what is wrong only after the first attempt.
  const [tried, setTried] = useState(false)
  // The first field that is wrong. The dialog itself starts at the first field.
  const [focus, setFocus] = useState<{ id: string }>()
  const { values, fields } = settleEdits(before, edits, fieldsFor)
  const writable = fields.filter(({ readOnly }) => readOnly !== true)
  function check(field: WorkItemField) {
    const { problem, tidy } = kindOf(field.type)
    const written = values.get(field.id)
    return problem(edits.has(field.id) ? tidy(written) : written, field, t)
  }
  // Shows nothing wrong until the next attempt. What the person wrote stays.
  function restart() {
    setTried(false)
    setFocus(undefined)
  }
  return {
    fields,
    values,
    edits,
    change: (id: string, value: WorkItemValue | undefined) => {
      setEdits((previous) => withEdit(before, previous, id, value))
    },
    errorOf: (field: WorkItemField) => (tried ? check(field) : undefined),
    focusOf: ({ id }: WorkItemField) => (focus?.id === id ? focus : undefined),
    // Whether the form can go. If not, the focus moves to the first field that is wrong.
    accept: (takesFocus = true) => {
      setTried(true)
      const wrong = writable.find((field) => check(field) !== undefined)
      setFocus(takesFocus && wrong ? { id: wrong.id } : undefined)
      return !wrong
    },
    changed: () => changedValues(writable, before, edits),
    restart,
    // Starts the next one with the fields that it shares with this one, at the field `first`.
    next: (shares: (field: WorkItemField) => boolean, first: string) => {
      const shared = fields.filter(shares).map(({ id }) => id)
      setEdits(new Map([...edits].filter(([id]) => shared.includes(id))))
      setTried(false)
      setFocus({ id: first })
    },
    // Starts again, with nothing written.
    clear: () => {
      setEdits(new Map())
      restart()
    },
  }
}
