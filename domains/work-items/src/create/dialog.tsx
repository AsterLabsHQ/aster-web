import { currentDay, useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import { useAnswer, useKept, type Reading } from '@aster/platform'
import {
  EmptyState,
  FormDialog,
  FormSkeleton,
  Input,
  Select,
  isWeekend,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import { FormField } from '../form-fields'
import type {
  RecordCreateForm,
  RecordMember,
  RecordRefusal,
  RecordsApi,
  RecordSnapshot,
  RecordType,
} from '../record/api'
import { peopleOf, toMention } from '../record/members'
import { useFieldForm } from '../use-field-form'
import { textOf, textValue } from '../values'
import { describeCreateForm, titleField, toNewRecord } from './definition'

export type NewItemProps = {
  readonly api: RecordsApi
  readonly projectId: string
  // The types that this person can choose from, at least one.
  readonly types: readonly [RecordType, ...RecordType[]]
  // The member who is signed in.
  readonly me: string
  // What a person wrote is still there when it opens again.
  readonly open: boolean
  readonly onClose: () => void
  readonly onCreated: (record: RecordSnapshot) => void
} & Pick<FormDialogProps, 'returnFocus'>

type Needed = {
  readonly form: RecordCreateForm
  readonly members: readonly RecordMember[]
}

function formReading(
  { readCreateForm, members }: RecordsApi,
  projectId: string,
  typeId: string,
): Reading<Needed> {
  return {
    kind: 'detail',
    name: ['create-form', projectId, typeId],
    staleTime: 0,
    read: async (signal) => {
      const [form, people] = await Promise.all([
        readCreateForm(projectId, typeId, signal),
        members(projectId, signal),
      ])
      return { form, members: people }
    },
  }
}

function useRefusals() {
  const t = useMessages()
  return (refusal: RecordRefusal) => {
    switch (refusal) {
      case 'stale':
        return t('createStale')
      case 'forbidden':
        return t('createForbidden')
      case 'incomplete':
        return t('createIncomplete')
      case 'invalid':
        return t('recordInvalid')
      case 'gone':
        return t('placeGone')
      case 'failed':
        return t('recordFailed')
    }
  }
}

// Asks for what a new item needs, as the project defines it for the type.
export function NewItemDialog({
  api,
  projectId,
  types,
  me,
  open,
  onClose,
  onCreated,
  returnFocus,
}: NewItemProps) {
  const t = useMessages()
  const locale = useLocale()
  const refusalText = useRefusals()
  const [today] = useState(currentDay)
  const [typeId, setTypeId] = useState(types[0].id)
  const type = types.find(({ id }) => id === typeId) ?? types[0]
  const reading = formReading(api, projectId, type.id)
  const answer = useAnswer({ ...reading, select: (value: Needed) => value })
  const kept = useKept(reading)
  const needed = answer.state === 'ready' ? answer.value : undefined
  const described =
    needed &&
    describeCreateForm(needed.form, type, {
      owner: t('gridOwner'),
      schedule: t('gridSchedule'),
      estimate: t('gridEstimate'),
    })
  const title = titleField(t('gridTitle'))
  const entry = useFieldForm(described?.suggested, (values) => [
    title,
    ...(described?.fieldsFor(values) ?? []),
  ])
  const [request, setRequest] = useState<
    'idle' | 'pending' | 'done' | { readonly refusal: string }
  >('idle')
  // The same item keeps its key, so trying again never makes two of them.
  const [sent, setSent] = useState<{ item: string; key: string }>()
  if (open && request === 'done') {
    // The last one stays to be seen while the dialog fades out. The next one starts empty.
    entry.clear()
    setSent(undefined)
    setRequest('idle')
  }
  const lacking = [
    ...(described?.missingFor(entry.values) ?? []),
    ...(described?.lacksBusinessLine(entry.values) === true
      ? [t('createLine')]
      : []),
  ]
  const problem =
    lacking.length > 0
      ? t('createMissing', {
          fields: new Intl.ListFormat(locale).format(lacking),
        })
      : typeof request === 'object'
        ? request.refusal
        : undefined
  function forgetRefusal() {
    if (typeof request === 'object') setRequest('idle')
  }
  async function submit(form: RecordCreateForm) {
    if (!entry.accept()) return
    const item = toNewRecord(form, type, entry.changed())
    if (!item) return
    const content = JSON.stringify(item)
    const key = sent?.item === content ? sent.key : api.newKey()
    setSent({ item: content, key })
    setRequest('pending')
    const result = await api.create(projectId, key, item)
    if (typeof result === 'string') {
      // The fields that the project has now. What the person wrote stays.
      if (result === 'stale') await kept.refresh()
      setRequest({ refusal: refusalText(result) })
      return
    }
    setRequest('done')
    onCreated(result)
    onClose()
  }
  const people = peopleOf(needed?.members ?? [], me)
  const page = { locale, today, calendar: { isNonWorking: isWeekend } }
  return (
    <FormDialog
      open={open}
      onOpenChange={() => {
        forgetRefusal()
        onClose()
      }}
      returnFocus={returnFocus}
      title={t('createTitle', { type: type.name })}
      description={t('createDetail')}
      submitLabel={t('createSubmit')}
      cancelLabel={t('stepCancel')}
      pending={request === 'pending' ? t('createPending') : undefined}
      blocked={!needed || lacking.length > 0}
      error={request === 'pending' ? undefined : problem}
      onSubmit={() => {
        if (needed) void submit(needed.form)
      }}
    >
      <Input
        size="md"
        label={title.name}
        value={textOf(entry, title.id)}
        onChange={(text) => {
          entry.change(title.id, textValue(text))
        }}
        error={entry.errorOf(title)}
        focusRequest={entry.focusOf(title)}
      />
      {types.length > 1 && (
        <Select
          label={t('createType')}
          options={types.map(({ id, name }) => ({ value: id, label: name }))}
          value={type.id}
          disabled={request === 'pending'}
          onValueChange={(next) => {
            // What was wrong belongs to the other type. What the person wrote stays.
            forgetRefusal()
            entry.restart()
            setTypeId(next)
          }}
        />
      )}
      {answer.state === 'failed' ? (
        <EmptyState
          icon="CircleAlert"
          alert
          title={t('createNotLoaded')}
          action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
        />
      ) : needed ? (
        entry.fields
          .filter(({ id }) => id !== title.id)
          .map((field) => (
            <FormField
              key={field.id}
              field={field}
              value={entry.values.get(field.id)}
              error={entry.errorOf(field)}
              focusRequest={entry.focusOf(field)}
              page={page}
              people={people}
              mentions={needed.members.map(toMention)}
              onChange={(value) => {
                entry.change(field.id, value)
              }}
            />
          ))
      ) : (
        <FormSkeleton label={t('createLoading')} />
      )}
    </FormDialog>
  )
}
