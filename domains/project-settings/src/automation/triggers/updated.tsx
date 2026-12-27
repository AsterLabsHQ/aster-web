import { useMessages } from '@aster/i18n/automation-events'
import type { TriggerProps } from '../entry'
import { PartChoice } from '../part-choice'
import { fieldsOf } from '../selectors'
import { WhenType } from './parts'

export function Updated(control: TriggerProps) {
  const t = useMessages()
  const { value, context, disabled, onChange, showErrors } = control
  const { fieldId, ...base } = value
  return (
    <>
      <WhenType control={control} />
      <PartChoice
        optional
        label={t('whenField')}
        parts={fieldsOf(context.definition, value.typeId)}
        value={fieldId}
        disabled={disabled || value.typeId === undefined}
        showErrors={showErrors}
        prompt={t('whenEveryField')}
        onChange={(id) => {
          onChange(id ? { ...base, fieldId: id } : base)
        }}
      />
    </>
  )
}
