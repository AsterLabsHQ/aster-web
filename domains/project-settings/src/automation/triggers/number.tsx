import { useMessages } from '@aster/i18n/automation-events'
import { Input } from '@aster/ui'
import { useState } from 'react'
import { inRange } from '../schedule-validation'

export const limits = {
  offset: { min: -365, max: 365, message: 'planOffsetRange' },
  repeat: { min: 1, max: 365, message: 'planRepeatRange' },
  duration: { min: 1, max: 525600, message: 'planMinutesRange' },
} as const

export function PlanNumber({
  label,
  limit,
  value,
  disabled,
  showErrors,
  reversed,
  onChange,
}: {
  readonly label: string
  readonly limit: (typeof limits)[keyof typeof limits]
  readonly value: number
  readonly disabled: boolean
  readonly showErrors: boolean
  readonly reversed?: boolean
  readonly onChange: (number: number) => void
}) {
  const t = useMessages()
  const { min, max, message } = limit
  // A partial sign or an empty input must block saving, never become zero.
  const [text, setText] = useState('')
  const draft = Number.isNaN(value) ? text : String(value)
  const error = !inRange(value, min, max)
    ? message
    : reversed === true
      ? 'planWindowOrder'
      : undefined
  return (
    <Input
      label={label}
      value={draft}
      disabled={disabled}
      error={
        error && (showErrors || (draft !== '' && draft !== '-'))
          ? t(error)
          : undefined
      }
      onChange={(raw) => {
        const n = Number(raw)
        if (/^-?\d+$/.test(raw) && Number.isSafeInteger(n)) onChange(n)
        else {
          setText(raw)
          onChange(Number.NaN)
        }
      }}
    />
  )
}
