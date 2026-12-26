import { useMessages } from '@aster/i18n/work-items'
import { FormDialog, type FormDialogProps } from '@aster/ui'
import { useState } from 'react'
import { kindOf, type EditorPage } from './fields'
import { useFormFiles } from './files/use-saved'
import { FormField } from './form-fields'
import type {
  WorkItemDetail,
  WorkItemPeople,
  WorkItemStatus,
  WorkItemStepForm,
  WorkItemValue,
} from './types'
import { useFieldForm } from './use-field-form'
import { sameValue, type FieldValues } from './values'

// Asks for what the workflow needs before the item gets the status. It stays open until
// the server has accepted, so nothing that a person wrote is lost.
export function StepDialog({
  status,
  form,
  before,
  moved,
  returnFocus,
  page,
  people,
  mentions,
  onSubmit,
  onClose,
}: {
  status: WorkItemStatus
  form: WorkItemStepForm
  // What the item has at the moment.
  before: FieldValues
  // The item got another status meanwhile, so this step no longer exists.
  moved: boolean
  returnFocus: FormDialogProps['returnFocus']
  page: EditorPage
  people: WorkItemPeople
  mentions: WorkItemDetail['mentions']
  // Resolves to the reason when the server refuses.
  onSubmit: (values: FieldValues) => Promise<string | undefined>
  onClose: () => void
}) {
  const t = useMessages()
  const files = useFormFiles(form.fields)
  const entry = useFieldForm(before, () => form.fields)
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<string>()
  // What a field had when this person began to change it. Nobody replaces a newer text
  // without knowing.
  const [seen, setSeen] = useState<FieldValues>(new Map())
  function see(id: string) {
    setSeen((known) => new Map(known).set(id, before.get(id)))
  }
  function change(id: string, value: WorkItemValue | undefined) {
    if (!entry.edits.has(id)) see(id)
    entry.change(id, value)
  }
  async function submit() {
    if (moved || !entry.accept()) return
    const changed = entry.changed()
    const overtaken = form.fields.find(
      ({ id, type }) =>
        kindOf(type).written === true &&
        changed.has(id) &&
        !sameValue(before.get(id), seen.get(id)),
    )
    if (overtaken) {
      see(overtaken.id)
      setRefusal(t('textOvertaken', { field: overtaken.name }))
      return
    }
    setPending(true)
    setRefusal(undefined)
    const reason = await onSubmit(changed)
    setPending(false)
    if (reason !== undefined) {
      setRefusal(reason)
      return
    }
    files.take()
    onClose()
  }
  const problem = moved ? t('stepMoved') : refusal
  return (
    <FormDialog
      open
      returnFocus={returnFocus}
      onOpenChange={() => {
        files.clear()
        onClose()
      }}
      title={form.name}
      description={t('stepDetail', { status: status.label })}
      submitLabel={t('stepSubmit')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('gridSaving') : undefined}
      error={pending ? undefined : problem}
      onSubmit={() => {
        void submit()
      }}
    >
      {form.fields.map((field) => (
        <FormField
          key={field.id}
          field={field}
          value={entry.values.get(field.id)}
          error={entry.errorOf(field)}
          focusRequest={entry.focusOf(field)}
          page={page}
          people={people}
          mentions={mentions}
          onChange={(value) => {
            change(field.id, value)
          }}
        />
      ))}
    </FormDialog>
  )
}
