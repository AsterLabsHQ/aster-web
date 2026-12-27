import type { StepProps } from '../entry'
import { Values } from '../values'

export function SetFields({
  value,
  context,
  disabled,
  showErrors,
  onChange,
}: StepProps) {
  return (
    <Values
      context={context}
      typeId={context.trigger.typeId}
      values={value.values}
      disabled={disabled}
      showErrors={showErrors}
      onChange={(values) => {
        onChange({ ...value, values })
      }}
    />
  )
}
