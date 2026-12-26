import { currentDay, useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import { useAnswer, useKept, useSendKey, type Reading } from '@aster/platform'
import {
  Checkbox,
  EmptyState,
  FormDialog,
  FormSkeleton,
  Input,
  Select,
  isWeekend,
  type CalendarDate,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import { kindOf } from '../fields'
import type { FilesApi } from '../files/api'
import { FilesScope } from '../files/scope'
import { formPlace, useFileDesk } from '../files/use-desk'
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
import { datesValue, textOf, textValue } from '../values'
import type { WorkItemDays, WorkItemPreset } from '../types'
import { describeCreateForm, titleField, toNewRecord } from './definition'

// Items that come one after the other differ in their texts and files.
const ownPlaces: ReadonlySet<string> = new Set(['section', 'files'])

export type NewItemProps = {
  readonly api: Pick<
    RecordsApi,
    'members' | 'readCreateForm' | 'create' | 'newKey'
  > & { readonly files: FilesApi }
  readonly projectId: string
  // The types that this person can choose from, at least one.
  readonly types: readonly [RecordType, ...RecordType[]]
  // The member who is signed in.
  readonly me: string
  // What a person wrote is still there when it opens again.
  readonly open: boolean
  // The day where a person asked for this item in the calendar.
  readonly day?: CalendarDate | undefined
  readonly preset?: WorkItemPreset | undefined
  readonly calendarFields?: WorkItemDays['calendar']
  readonly onClose: () => void
  // `stays`: the dialog is there for the next one, and names this one itself.
  readonly onCreated: (record: RecordSnapshot, stays: boolean) => void
} & Pick<FormDialogProps, 'returnFocus'>

type Needed = {
  readonly form: RecordCreateForm
  readonly members: readonly RecordMember[]
}

function formReading(
  { readCreateForm, members }: NewItemProps['api'],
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
      case 'closed':
        return t('recordClosed')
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
  day,
  preset,
  calendarFields,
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
  const desk = useFileDesk(api.files, projectId)
  const [request, setRequest] = useState<
    'idle' | 'pending' | 'done' | { readonly refusal: string }
  >('idle')
  const [another, setAnother] = useState(false)
  const [made, setMade] = useState<string>()
  const [canStart, setCanStart] = useState(true)
  // The same item keeps its key, so trying again never makes two of them.
  const { keyFor, forget } = useSendKey(api.newKey)
  if (open && request === 'done') {
    // The last one stays to be seen while the dialog fades out. The next one starts empty.
    entry.clear()
    forget()
    setRequest('idle')
    setCanStart(true)
  } else if (open && canStart && preset && described) {
    const field = entry.fields.find(({ id }) => id === preset.id)
    if (field && field.readOnly !== true) {
      const allowed =
        field.type.kind !== 'options' ||
        field.type.options.some(
          ({ id, disabled }) =>
            disabled !== true &&
            preset.value?.kind === 'ids' &&
            preset.value.ids.includes(id),
        )
      if (preset.value === undefined ? field.required !== true : allowed)
        entry.change(field.id, preset.value)
    }
    setCanStart(false)
  } else if (open && canStart && day && described) {
    // Wait for the form, then let the person change or clear these dates.
    if (calendarFields) {
      const { startFieldId, endFieldId } = calendarFields
      for (const field of entry.fields)
        if (field.id === startFieldId || field.id === endFieldId)
          entry.change(field.id, datesValue({ start: day, end: day }))
    } else {
      const dates = described.startOn(day)
      if (dates) entry.change(dates.id, dates.value)
    }
    setCanStart(false)
  }
  const lacking = [
    ...(described?.missingFor(entry.values) ?? []),
    ...(described?.lacksBusinessLine(entry.values) === true
      ? [t('createLine')]
      : []),
  ]
  // Nobody can make this item here, whatever they write.
  function unfitText() {
    if (described?.lacksRole === true) return t('createRoles')
    if (lacking.length === 0) return undefined
    return t('createMissing', {
      fields: new Intl.ListFormat(locale).format(lacking),
    })
  }
  const unfit = unfitText()
  const problem =
    unfit ?? (typeof request === 'object' ? request.refusal : undefined)
  function forgetRefusal() {
    if (typeof request === 'object') setRequest('idle')
  }
  async function submit(form: RecordCreateForm) {
    if (!entry.accept()) return
    const item = toNewRecord(form, type, entry.changed())
    if (!item) return
    setRequest('pending')
    const result = await api.create(projectId, keyFor(item), item)
    if (typeof result === 'string') {
      // The fields that the project has now. What the person wrote stays.
      if (result === 'stale') await kept.refresh()
      setRequest({ refusal: refusalText(result) })
      return
    }
    for (const { id } of entry.fields) desk.take(formPlace(id))
    onCreated(result, another)
    if (another) {
      setMade([result.displayCode, result.title].filter(Boolean).join(' '))
      entry.next(
        ({ id, type }) => id !== title.id && !ownPlaces.has(kindOf(type).place),
        title.id,
      )
      forget()
      setRequest('idle')
      return
    }
    setRequest('done')
    setMade(undefined)
    onClose()
  }
  const people = peopleOf(needed?.members ?? [], me)
  const page = { locale, today, calendar: { isNonWorking: isWeekend } }
  return (
    <FilesScope scope={{ api: api.files, desk, projectId }}>
      <FormDialog
        open={open}
        onOpenChange={() => {
          // A draft keeps what the person wrote. The day or the column is the one
          // where they ask for it the next time.
          setCanStart(true)
          forgetRefusal()
          setMade(undefined)
          onClose()
        }}
        returnFocus={returnFocus}
        title={t('createTitle', { type: type.name })}
        description={t('createDetail')}
        submitLabel={t('createSubmit')}
        cancelLabel={t('stepCancel')}
        beside={
          <Checkbox
            label={t('createAnother')}
            checked={another}
            onCheckedChange={setAnother}
            disabled={request === 'pending'}
          />
        }
        pending={request === 'pending' ? t('createPending') : undefined}
        blocked={!needed || unfit !== undefined}
        error={request === 'pending' ? undefined : problem}
        done={made === undefined ? undefined : t('createDone', { item: made })}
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
    </FilesScope>
  )
}
