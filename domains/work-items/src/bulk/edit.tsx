import { useMessages } from '@aster/i18n/bulk'
import { Button, Description, FormDialogStep, FormValue } from '@aster/ui'
import { useState } from 'react'
import { kindOf, useDisplayText, useFieldReading } from '../fields'
import { describeRow, task } from '../record/definition'
import type { WorkItemField } from '../types'
import { useFieldForm } from '../use-field-form'
import { idsValue, type FieldValues } from '../values'
import type { ActiveList, CommandContext } from './context'
import { Steps, useEditor } from './editor'
import { FieldEdit, FieldPicker, editableFields } from './fields'
import { editInput } from './model'

function useValues(list: ActiveList) {
  const t = useMessages()
  const reading = useFieldReading(list.page.today, list.schema.people)
  const text = useDisplayText()
  return (field: WorkItemField, values: FieldValues) => {
    const value = values.get(field.id)
    const display = kindOf(field.type).display(value, reading)
    if (display) return text(display)
    if (value?.kind === 'text') return value.text
    return t('bulkNoValue')
  }
}

function Edit({
  context,
  list,
}: {
  context: CommandContext
  list: ActiveList
}) {
  const t = useMessages()
  const editor = useEditor(context)
  const mine = context.mode === 'mine'
  const [chosen, choose] = useState<readonly WorkItemField[]>(() =>
    mine ? editableFields(list).filter((field) => field.id === task.owner) : [],
  )
  const ids = chosen.map((field) => field.id)
  const [clear, setClear] = useState<ReadonlySet<string>>(new Set())
  const [invalid, report] = useState(false)
  const [initial] = useState<FieldValues>(() =>
    mine
      ? new Map([[task.owner, idsValue([list.schema.people.me])]])
      : new Map(),
  )
  const available = editableFields(list)
  const fields = chosen.flatMap(
    (previous) =>
      available.find(
        (field) =>
          field.id === previous.id && field.type.kind === previous.type.kind,
      ) ?? [],
  )
  const removed = chosen.filter(
    (previous) => !fields.some((field) => field.id === previous.id),
  )
  const form = useFieldForm(initial, () =>
    fields
      .filter((field) => !clear.has(field.id))
      .map((field) => ({ ...field, required: true })),
  )
  const valueOf = useValues(list)
  const missing =
    removed.length > 0 ||
    fields.some((field) => field.required === true && clear.has(field.id))
  const incomplete = fields.some(
    (field) => kindOf(field.type).place === 'files' && !clear.has(field.id),
  )
  function summary(values: FieldValues) {
    return fields.map((field) => (
      <FormValue key={field.id} label={field.name} emptyText={t('bulkNoValue')}>
        {clear.has(field.id) ? t('bulkEmpty') : valueOf(field, values)}
      </FormValue>
    ))
  }
  function review() {
    if (!form.accept()) return
    const values = new Map(
      fields.map((field) => [
        field.id,
        clear.has(field.id)
          ? undefined
          : kindOf(field.type).tidy(form.values.get(field.id)),
      ]),
    )
    const input = editInput(
      list.type,
      list.rows,
      context.configRevision,
      values,
    )
    report(!input)
    if (!input) return
    const current = new Map(
      list.rows.map((row) => {
        const before = describeRow(row, list.type).values
        return [
          row.id,
          fields
            .map((field) =>
              t('bulkValue', {
                field: field.name,
                value: valueOf(field, before),
              }),
            )
            .join(' · '),
        ]
      }),
    )
    editor.onReview(input, summary(values), current)
  }
  function clearing(id: string, checked: boolean) {
    const next = new Set(clear)
    if (checked) next.add(id)
    else next.delete(id)
    setClear(next)
  }
  function remove(field: WorkItemField) {
    choose(chosen.filter((one) => one.id !== field.id))
    clearing(field.id, false)
    form.change(field.id, undefined)
  }
  if (editor.review) return editor.review
  return (
    <FormDialogStep
      title={context.title}
      open={context.open}
      description={t('bulkEditNote')}
      submitLabel={t('bulkReview')}
      cancelLabel={t('bulkCancel')}
      onOpenChange={context.onClose}
      onSubmit={review}
      error={
        missing
          ? t('bulkChangedElsewhere')
          : invalid
            ? t('bulkInvalid')
            : editor.error
      }
      pending={editor.loading ? t('bulkChecking') : undefined}
      blocked={!ids.length || missing || incomplete}
    >
      <FieldPicker
        list={list}
        ids={ids}
        choose={(field) => {
          choose([...chosen, field])
        }}
      />
      {removed.map((field) => (
        <Button
          key={field.id}
          onClick={() => {
            remove(field)
          }}
        >
          {t('bulkRemove', { name: field.name })}
        </Button>
      ))}
      {fields.map((field) => (
        <FieldEdit
          key={field.id}
          list={list}
          field={field}
          form={form}
          cleared={clear.has(field.id)}
          change={(checked) => {
            clearing(field.id, checked)
          }}
          remove={() => {
            remove(field)
          }}
        />
      ))}
      {editor.error !== undefined && (
        <Description>{t('bulkReviewCurrent')}</Description>
      )}
    </FormDialogStep>
  )
}

export default function EditDialog({ context }: { context: CommandContext }) {
  if (!('list' in context)) return null
  return (
    <Steps context={context}>
      <Edit context={context} list={context.list} />
    </Steps>
  )
}
