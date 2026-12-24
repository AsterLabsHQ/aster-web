import { TextEditor } from '@aster/editor'
import { useMessages } from '@aster/i18n'
import {
  DateField,
  Input,
  SearchSelect,
  Textarea,
  type Choice,
} from '@aster/ui'
import { useState } from 'react'
import { useComposerLabels } from './composer-labels'
import { useDateLabels, useDateTexts } from './dates'
import {
  toChoice,
  toTags,
  usePeople,
  useTags,
  type EditorPage,
} from './field-editors'
import { isFormatted, maxTextBytes, useFieldTexts } from './field-kinds'
import { usePersonOf } from './people'
import { usePickerLabels } from './picker-labels'
import type {
  WorkItemDetail,
  WorkItemField,
  WorkItemPeople,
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
  type FieldValues,
} from './values'

type FormFieldProps = {
  readonly field: WorkItemField
  readonly values: FieldValues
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

function TagsField({
  value,
  label,
  placeholder,
  error,
  focusRequest,
  allowClear,
  onChange,
}: {
  value: readonly string[]
  label: string
  placeholder: string
  error: string | undefined
  focusRequest: object | undefined
  allowClear: boolean
  onChange: (words: readonly string[]) => void
}) {
  function change(next: readonly Choice[]) {
    onChange(next.map(({ id }) => id))
  }
  const tags = useTags(toTags(value), change)
  return (
    <SearchSelect
      value={tags.value}
      items={tags.items}
      labels={tags.labels}
      search={tags.search}
      onValueChange={tags.onValueChange}
      multiple
      label={label}
      placeholder={placeholder}
      error={error}
      focusRequest={focusRequest}
      allowClear={allowClear}
    />
  )
}

function FormattedField({
  value,
  label,
  error,
  focusRequest,
  mentions,
  onChange,
}: {
  value: string
  label: string
  error: string | undefined
  focusRequest: object | undefined
  mentions: WorkItemDetail['mentions']
  onChange: (text: string) => void
}) {
  const t = useMessages()
  const labels = useComposerLabels(false)
  // The editor reads its text once. Another text comes from the server.
  const [shown, setShown] = useState({ text: value, round: 0 })
  const { round } = shown
  if (value !== shown.text) setShown({ text: value, round: round + 1 })
  return (
    <TextEditor
      key={round}
      text={value}
      maxBytes={maxTextBytes}
      required={false}
      people={mentions}
      focusRequest={focusRequest}
      labels={{ ...labels, text: label, placeholder: t('textPlaceholder') }}
      onTextChange={(next) => {
        // An editor that goes away reports its last text, which the next one has to show.
        setShown((current) =>
          current.round === round ? { text: next, round } : current,
        )
        onChange(next)
      }}
      actions={{ error }}
    />
  )
}

// One field of a form in a dialog. The caller keeps its value.
export function FormField({
  field,
  values,
  error,
  focusRequest,
  onChange,
  page,
  people,
  mentions,
}: FormFieldProps & {
  page: EditorPage
  people: WorkItemPeople
  mentions: WorkItemDetail['mentions']
}) {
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
      if (isFormatted(type))
        return (
          <FormattedField
            {...shared}
            value={textOf(item, id)}
            mentions={mentions}
            onChange={changeText}
          />
        )
      // A person can write more here than in a field of one line.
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
    case 'tags':
      return (
        <TagsField
          {...shared}
          placeholder={placeholder}
          allowClear={allowClear}
          value={idsOf(item, id)}
          onChange={(words) => {
            onChange(idsValue(words))
          }}
        />
      )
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
          allowClear={allowClear}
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
