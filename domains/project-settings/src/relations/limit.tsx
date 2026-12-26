import { useMessages } from '@aster/i18n/project-settings'
import { Select } from '@aster/ui'

const any = ''

// How many items one item can have on the other side.
export function LimitChoice({
  label,
  value,
  disabled,
  onChange,
}: {
  readonly label: string
  readonly value: number | undefined
  readonly disabled: boolean
  readonly onChange: (most: number | undefined) => void
}) {
  const t = useMessages()
  // Another number can come from a template. It stays until somebody chooses again.
  const numbers = value === undefined || value === 1 ? [1] : [1, value]
  return (
    <Select
      label={label}
      disabled={disabled}
      options={[
        { value: any, label: t('limitNone') },
        ...numbers.map((most) => ({
          value: String(most),
          label: t('limitMost', { count: most }),
        })),
      ]}
      value={value === undefined ? any : String(value)}
      onValueChange={(next) => {
        onChange(next === any ? undefined : Number(next))
      }}
    />
  )
}
