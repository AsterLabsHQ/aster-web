import { useMessages } from '@aster/i18n/automation'
import { Select } from '@aster/ui'
import type { Executor } from './port'

export function Application({
  executors,
  value,
  onChange,
  disabled,
  showErrors,
}: {
  readonly executors: readonly Executor[]
  readonly value: string
  readonly onChange: (id: string) => void
  readonly disabled: boolean
  readonly showErrors: boolean
}) {
  const t = useMessages()
  const missing = !!value && !executors.some((one) => one.id === value)
  const options = executors.map(({ id, name }) => ({ value: id, label: name }))
  return (
    <Select
      label={t('autoApplication')}
      placeholder={t('autoChoose')}
      options={
        missing
          ? [...options, { value, label: t('autoAppGone'), disabled: true }]
          : options
      }
      value={value}
      disabled={disabled}
      error={
        missing
          ? t('autoAppGone')
          : showErrors && !value
            ? t('autoChoose')
            : undefined
      }
      onValueChange={onChange}
    />
  )
}
