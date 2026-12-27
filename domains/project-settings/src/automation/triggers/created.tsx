import { useMessages } from '@aster/i18n/automation-events'
import { Checkbox } from '@aster/ui'
import type { TriggerProps } from '../entry'
import { WhenType } from './parts'

export function Created(control: TriggerProps) {
  const t = useMessages()
  const { value, disabled, onChange } = control
  return (
    <>
      <WhenType control={control} />
      <Checkbox
        label={t('whenImported')}
        checked={value.includeImported === true}
        disabled={disabled}
        onCheckedChange={(includeImported) => {
          onChange({ ...value, includeImported })
        }}
      />
    </>
  )
}
