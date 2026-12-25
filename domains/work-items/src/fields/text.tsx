import { bytes, TextEditor } from '@aster/editor'
import { useMessages } from '@aster/i18n/work-items'
import { Input, Textarea, TextEdit } from '@aster/ui'
import { useState } from 'react'
import { useComposerLabels } from '../composer-labels'
import type { WorkItemFieldType } from '../types'
import { textIn, textValue } from '../values'
import {
  common,
  missing,
  ungrouped,
  type FieldControlProps,
  type FieldEditorProps,
  type FieldKind,
  type Translate,
} from './kind'
import { isWebAddress } from './numbers'

type TextType = Extract<WorkItemFieldType, { kind: 'text' }>

// What the server keeps of a formatted text.
export const maxTextBytes = 32_768

const places = {
  line: 'row',
  link: 'row',
  paragraphs: 'lines',
  formatted: 'section',
} as const satisfies Record<TextType['format'], FieldKind['place']>

export function TextLineEditor({
  props: { field, value, onChange, onClose },
  kind: { tidy, problem },
  multiline,
}: {
  props: FieldEditorProps
  kind: Pick<FieldKind, 'tidy' | 'problem'>
  multiline: boolean
}) {
  const t = useMessages()
  return (
    <TextEdit
      multiline={multiline}
      label={field.name}
      value={textIn(value)}
      validate={(text) => problem(textValue(text), field, t)}
      onCommit={(text) => {
        const next = tidy(textValue(text))
        if (textIn(next) !== textIn(value)) onChange(next)
      }}
      onClose={onClose}
    />
  )
}

function FormattedControl({
  value: written,
  label,
  error,
  focusRequest,
  mentions,
  onChange,
}: FieldControlProps) {
  const t = useMessages()
  const labels = useComposerLabels(false)
  const value = textIn(written)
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
        onChange(textValue(next))
      }}
      actions={{ error }}
    />
  )
}

function wrong(
  { format, most }: Pick<TextType, 'format'> & { most: number },
  text: string,
  t: Translate,
) {
  if (format === 'formatted')
    return bytes(text) > maxTextBytes ? t('textTooLong') : undefined
  const line = text.trim()
  if (line.length > most) return t('textMost', { most })
  return format === 'link' && !isWebAddress(line)
    ? t('itemsLinkInvalid')
    : undefined
}

export function textKind({ format, most = Infinity }: TextType): FieldKind {
  const link = format === 'link'
  const long = format === 'formatted' || format === 'paragraphs'
  const kind: Pick<FieldKind, 'problem' | 'tidy'> = {
    problem: (value, field, t) =>
      textIn(value).trim() === ''
        ? missing(field, t)
        : wrong({ format, most }, textIn(value), t),
    // Only a long text may begin with a space. Nothing but spaces is no text.
    tidy: (value) => {
      const text = textIn(value).trim()
      return text !== '' && long ? value : textValue(text)
    },
  }
  return {
    ...common,
    ...kind,
    icon: link ? 'Link' : 'FileText',
    place: places[format],
    ...(link && { follows: true }),
    written: true,
    display: (value) => {
      const text = textIn(value)
      if (text === '') return
      return link ? { kind: 'link', href: text } : { kind: 'text', text }
    },
    queries: ({ id, name }) => [
      {
        ...ungrouped,
        id,
        label: name,
        sortable: !long,
        type: { kind: 'text' },
      },
    ],
    // A long text has its place in the drawer.
    ...(!long && {
      column: {
        width: 220,
        edit: (field, { t }) => ({
          kind: 'text',
          value: ({ values }) => textIn(values.get(field.id)),
          validate: (text) => kind.problem(textValue(text), field, t),
        }),
      },
    }),
    editor: (props) => (
      <TextLineEditor props={props} kind={kind} multiline={long} />
    ),
    control: (props) => {
      const { label, error, focusRequest, value, onChange } = props
      function change(text: string) {
        onChange(textValue(text))
      }
      switch (format) {
        case 'formatted':
          return (
            <FormattedControl
              field={props.field}
              value={value}
              label={label}
              error={error}
              focusRequest={focusRequest}
              page={props.page}
              people={props.people}
              mentions={props.mentions}
              onChange={onChange}
            />
          )
        case 'link':
          return (
            <Input
              label={label}
              error={error}
              focusRequest={focusRequest}
              size="md"
              value={textIn(value)}
              onChange={change}
            />
          )
        // A person can write more here than in a field of one line.
        case 'line':
        case 'paragraphs':
          return (
            <Textarea
              label={label}
              error={error}
              focusRequest={focusRequest}
              value={textIn(value)}
              onValueChange={change}
            />
          )
      }
    },
  }
}
