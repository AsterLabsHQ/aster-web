import { useMessages } from '@aster/i18n'
import {
  DateField,
  FormDialog,
  Input,
  SearchSelect,
  Textarea,
  type Choice,
} from '@aster/ui'
import { useState } from 'react'
import { useDateLabels, useDateTexts } from './dates'
import { toChoice, usePeople, type EditorPage } from './field-editors'
import { useFieldTexts } from './field-kinds'
import { usePersonOf } from './people'
import { usePickerLabels } from './picker-labels'
import type {
  WorkItemField,
  WorkItemPeople,
  WorkItemStatus,
  WorkItemStepForm,
  WorkItemValue,
} from './types'
import {
  datesOf,
  datesValue,
  flagOf,
  idsOf,
  idsValue,
  textOf,
  textValue,
} from './values'

type Values = ReadonlyMap<string, WorkItemValue>

type StepFieldProps = {
  readonly field: WorkItemField
  readonly values: Values
  readonly error: string | undefined
  readonly focusRequest: object | undefined
  readonly onChange: (value: WorkItemValue | undefined) => void
}

function PeopleField({
  field,
  people,
  value,
  label,
  placeholder,
  error,
  focusRequest,
  allowClear,
  onChange,
}: {
  field: WorkItemField
  people: WorkItemPeople
  value: readonly string[]
  label: string
  placeholder: string
  error: string | undefined
  focusRequest: object | undefined
  allowClear: boolean
  onChange: (ids: readonly string[]) => void
}) {
  const { directory } = usePickerLabels()
  const { items, search } = usePeople(people)
  const personOf = usePersonOf(people)
  const chosen = value.flatMap((id) => personOf(id) ?? [])
  const shared = {
    label,
    placeholder,
    error,
    focusRequest,
    allowClear,
    items,
    search,
    labels: directory,
  }
  return field.type.kind === 'person' && field.type.multiple ? (
    <SearchSelect
      {...shared}
      multiple
      value={chosen}
      onValueChange={(next) => {
        onChange(next.map(({ id }) => id))
      }}
    />
  ) : (
    <SearchSelect
      {...shared}
      value={chosen[0] ?? null}
      onValueChange={(next) => {
        onChange(next ? [next.id] : [])
      }}
    />
  )
}

function StepField({
  field,
  values,
  error,
  focusRequest,
  onChange,
  page,
  people,
}: StepFieldProps & { page: EditorPage; people: WorkItemPeople }) {
  const t = useMessages()
  const { flags } = useFieldTexts()
  const { labels } = usePickerLabels()
  const dates = useDateLabels(page.locale)
  const texts = useDateTexts(page.today)
  const { id, name, type, required } = field
  const item = { values }
  const placeholder = t('formEmpty')
  const allowClear = required !== true
  const label = allowClear ? t('stepOptional', { field: name }) : name
  const shared = { label, error, focusRequest }
  function changeText(text: string) {
    onChange(textValue(text))
  }
  function single(
    choices: readonly Choice[],
    value: string | undefined,
    change: (id: string | undefined) => void,
  ) {
    return (
      <SearchSelect
        {...shared}
        placeholder={placeholder}
        allowClear={allowClear}
        items={choices}
        labels={labels}
        value={choices.find((choice) => choice.id === value) ?? null}
        onValueChange={(choice) => {
          change(choice?.id)
        }}
      />
    )
  }
  switch (type.kind) {
    case 'text':
      // A person can write a longer reason here than in a field of one line.
      return type.format === 'link' ? (
        <Input
          {...shared}
          size="md"
          value={textOf(item, id)}
          onChange={changeText}
        />
      ) : (
        <Textarea
          {...shared}
          value={textOf(item, id)}
          onValueChange={changeText}
        />
      )
    case 'number':
      return (
        <Input
          {...shared}
          size="md"
          value={textOf(item, id)}
          onChange={changeText}
        />
      )
    case 'options': {
      const choices = type.options.map(toChoice)
      const ids = idsOf(item, id)
      return type.multiple ? (
        <SearchSelect
          {...shared}
          multiple
          placeholder={placeholder}
          allowClear={allowClear}
          items={choices}
          labels={labels}
          value={choices.filter((choice) => ids.includes(choice.id))}
          onValueChange={(next) => {
            onChange(idsValue(next.map((choice) => choice.id)))
          }}
        />
      ) : (
        single(choices, ids[0], (next) => {
          onChange(idsValue(next === undefined ? [] : [next]))
        })
      )
    }
    case 'person':
      return (
        <PeopleField
          {...shared}
          field={field}
          people={people}
          placeholder={placeholder}
          allowClear={allowClear}
          value={idsOf(item, id)}
          onChange={(ids) => {
            onChange(idsValue(ids))
          }}
        />
      )
    case 'date':
    case 'dateRange': {
      const { start, end } = datesOf(item, id)
      return (
        <DateField
          label={label}
          form={{ error }}
          focusRequest={focusRequest}
          single={type.kind === 'date'}
          placeholder={placeholder}
          formatRange={() => texts.range(start, end)}
          dates={{ ...dates, today: page.today, calendar: page.calendar }}
          start={start}
          end={end}
          onChange={(from, to) => {
            onChange(datesValue({ start: from, end: to }))
          }}
        />
      )
    }
    case 'flag': {
      const on = flagOf(item, id)
      return single(
        [flags.on, flags.off].map(toChoice),
        on === undefined ? undefined : on ? flags.on.id : flags.off.id,
        (next) => {
          onChange(
            next === undefined
              ? undefined
              : { kind: 'flag', on: next === flags.on.id },
          )
        },
      )
    }
  }
}

// What the server needs to hear: every value, and which ones were emptied.
function changesOf({ fields, values: before }: WorkItemStepForm, now: Values) {
  return new Map(
    fields.flatMap(({ id, type }) => {
      const value = now.get(id)
      if (!value) return before.has(id) ? [[id, undefined] as const] : []
      const plain =
        value.kind === 'text' &&
        !(type.kind === 'text' && type.format === 'paragraphs')
      return [[id, plain ? textValue(value.text.trim()) : value] as const]
    }),
  )
}

// Asks for what the workflow needs before the item gets the status. It stays open until
// the server has accepted, so nothing that a person wrote is lost.
export function StepDialog({
  status,
  form,
  page,
  people,
  onSubmit,
  onClose,
}: {
  status: WorkItemStatus
  form: WorkItemStepForm
  page: EditorPage
  people: WorkItemPeople
  // Resolves to the reason when the server refuses.
  onSubmit: (
    values: ReadonlyMap<string, WorkItemValue | undefined>,
  ) => Promise<string | undefined>
  onClose: () => void
}) {
  const t = useMessages()
  const { validate } = useFieldTexts()
  const [values, setValues] = useState<Values>(form.values)
  // The fields show what is wrong only after the first attempt.
  const [tried, setTried] = useState(false)
  // The first field that is wrong. The dialog itself starts at the first field.
  const [focus, setFocus] = useState<{ id: string }>()
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<string>()
  function change(id: string, value: WorkItemValue | undefined) {
    const next = new Map(values)
    if (value) next.set(id, value)
    else next.delete(id)
    setValues(next)
  }
  function check(field: WorkItemField) {
    const value = values.get(field.id)
    if (value?.kind === 'text') return validate(field)(value.text)
    if (!value)
      return field.required === true
        ? t('itemsRequired', { field: field.name })
        : undefined
    return field.type.kind === 'dateRange' &&
      value.kind === 'dates' &&
      !(value.start && value.end)
      ? t('itemsBothDates')
      : undefined
  }
  async function submit() {
    setTried(true)
    const wrong = form.fields.find((field) => check(field) !== undefined)
    if (wrong) {
      setFocus({ id: wrong.id })
      return
    }
    setPending(true)
    setRefusal(undefined)
    const reason = await onSubmit(changesOf(form, values))
    setPending(false)
    if (reason === undefined) onClose()
    else setRefusal(reason)
  }
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={form.name}
      description={t('stepDetail', { status: status.label })}
      submitLabel={t('stepSubmit')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('gridSaving') : undefined}
      error={refusal}
      onSubmit={() => {
        void submit()
      }}
    >
      {form.fields.map((field) => (
        <StepField
          key={field.id}
          field={field}
          values={values}
          error={tried ? check(field) : undefined}
          focusRequest={focus?.id === field.id ? focus : undefined}
          page={page}
          people={people}
          onChange={(value) => {
            change(field.id, value)
          }}
        />
      ))}
    </FormDialog>
  )
}
