import { useMessages } from '@aster/i18n/project-settings'
import { Select, optionHue } from '@aster/ui'
import type { Condition, Field } from '../api'
import type { answersOf as answers } from './asked'
import { conditionOn } from './needs'

export type ConditionEditorProps = {
  readonly name: string
  readonly condition: Condition | undefined
  readonly fields: readonly Field[]
  // Where the field or answer decides about something else.
  readonly fieldLabel?: string
  readonly answerLabel?: string
  readonly focusRequest?: object | undefined
  readonly answersOf: (field: Field) => ReturnType<typeof answers>
  readonly disabled: boolean
  readonly onChange: (condition: Condition) => void
}

// Which answer to a field decides, such as about another one that is required then.
export function ConditionEditor({
  name,
  condition,
  fields,
  fieldLabel,
  answerLabel,
  focusRequest,
  answersOf,
  disabled,
  onChange,
}: ConditionEditorProps) {
  const t = useMessages()
  const field = fields.find(({ id }) => id === condition?.fieldId)
  const choices = (field ? answersOf(field) : []).map(({ equals, label }) => ({
    equals,
    value: String(equals),
    label,
    hue: optionHue(field?.options?.find(({ id }) => id === equals)?.color),
  }))
  const chosen = choices.find(({ equals }) => equals === condition?.equals)
  return (
    <div className="flex w-full min-w-0 gap-2">
      <div className="w-full min-w-0">
        <Select
          label={fieldLabel ?? t('conditionField', { name })}
          focusRequest={focusRequest}
          labelHidden
          size="md"
          placeholder={t('conditionFieldNone')}
          disabled={disabled}
          options={fields.map(({ id, name: label }) => ({ value: id, label }))}
          value={field?.id ?? ''}
          onValueChange={(id) => {
            const next = conditionOn(fields.find((one) => one.id === id))
            if (next) onChange(next)
          }}
        />
      </div>
      <div className="w-full min-w-0">
        <Select
          label={answerLabel ?? t('conditionAnswer', { name })}
          labelHidden
          size="md"
          placeholder={t('conditionAnswerNone')}
          disabled={disabled || !field}
          options={choices.map(({ value, label, hue }) => ({
            value,
            label,
            hue,
          }))}
          value={chosen?.value ?? ''}
          onValueChange={(value) => {
            const next = choices.find((one) => one.value === value)
            if (field && next)
              onChange({ fieldId: field.id, equals: next.equals })
          }}
        />
      </div>
    </div>
  )
}
