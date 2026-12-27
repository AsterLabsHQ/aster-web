import { useMessages } from '@aster/i18n/automation'
import type { Field } from '../api'
import { useValueError } from '../defaults/editors'
import type { DefaultInput } from '../defaults/values'
import { enteredValue } from './field-values'

export function ValueInput({
  field,
  value,
  required,
  disabled,
  focusRequest,
  error,
  onChange,
  showErrors,
}: {
  readonly field: Field
  readonly value: unknown
  readonly required: boolean
  readonly disabled: boolean
  readonly showErrors: boolean
  readonly focusRequest?: object | undefined
  readonly error?: string | undefined
  readonly onChange: (value: DefaultInput | undefined) => void
}) {
  const t = useMessages()
  const entry = enteredValue(field, value, required)
  const problem = useValueError(entry?.problem, t('valueInvalid'))
  if (!entry) return null
  const { Editor, input } = entry
  return (
    <Editor
      field={field}
      input={input}
      placeholder={t('valueChoose')}
      error={
        error ??
        (showErrors && input === undefined ? t('valueMissing') : problem)
      }
      disabled={disabled}
      focusRequest={focusRequest}
      onChange={onChange}
    />
  )
}
