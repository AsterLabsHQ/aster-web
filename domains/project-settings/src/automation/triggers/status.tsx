import { useMessages } from '@aster/i18n/automation-events'
import type { TriggerProps } from '../entry'
import { PartChoice } from '../part-choice'
import { statusesOf } from '../selectors'
import { WhenType } from './parts'

export function StatusChanged(control: TriggerProps) {
  const t = useMessages()
  const { value, context, disabled, onChange, showErrors } = control
  const { statusId, ...base } = value
  return (
    <>
      <WhenType control={control} />
      <PartChoice
        optional
        label={t('whenDestination')}
        parts={statusesOf(context.definition, value.typeId)}
        value={statusId}
        disabled={disabled || value.typeId === undefined}
        showErrors={showErrors}
        prompt={t('whenEveryStatus')}
        onChange={(id) => {
          onChange(id ? { ...base, statusId: id } : base)
        }}
      />
    </>
  )
}
