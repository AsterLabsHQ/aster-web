import { Input } from '@aster/ui'
import type { WorkItemFieldType } from '../types'
import { textIn, textValue } from '../values'
import {
  common,
  missing,
  ungrouped,
  type FieldKind,
  type Translate,
} from './kind'
import { isAmount } from './numbers'
import { TextLineEditor } from './text'

type NumberType = Extract<WorkItemFieldType, { kind: 'number' }>

function amount(unit: NumberType['unit'], value: string, t: Translate) {
  switch (unit) {
    case 'hours':
      return t('itemsHours', { hours: value })
    case 'percent':
      return t('itemsPercent', { percent: value })
    case undefined:
      return value
  }
}

function wrong(unit: NumberType['unit'], t: Translate) {
  switch (unit) {
    case 'hours':
      return t('itemsEstimateInvalid')
    case 'percent':
      return t('itemsPercentInvalid')
    case undefined:
      return t('itemsNumberInvalid')
  }
}

// Its value is a text, so that no digit is lost.
export function numberKind({ unit }: NumberType): FieldKind {
  const kind: Pick<FieldKind, 'problem' | 'tidy'> = {
    problem: (value, field, t) => {
      const text = textIn(value).trim()
      if (text === '') return missing(field, t)
      return isAmount(text, unit) ? undefined : wrong(unit, t)
    },
    tidy: (value) => textValue(textIn(value).trim()),
  }
  return {
    ...common,
    ...kind,
    icon: 'Hash',
    place: 'short',
    display: (value, { t }) => {
      const text = textIn(value)
      return text === ''
        ? undefined
        : { kind: 'number', text: amount(unit, text, t) }
    },
    queries: ({ id, name }) => [
      { ...ungrouped, id, label: name, type: { kind: 'number' } },
    ],
    column: {
      width: 124,
      align: 'end',
      copy: textIn,
      edit: (field, { t }) => ({
        kind: 'text',
        value: ({ values }) => textIn(values.get(field.id)),
        validate: (text) => kind.problem(textValue(text), field, t),
      }),
    },
    editor: (props) => (
      <TextLineEditor props={props} kind={kind} multiline={false} />
    ),
    control: ({ label, error, focusRequest, value, onChange }) => (
      <Input
        label={label}
        error={error}
        focusRequest={focusRequest}
        size="md"
        value={textIn(value)}
        onChange={(text) => {
          onChange(textValue(text))
        }}
      />
    ),
  }
}
