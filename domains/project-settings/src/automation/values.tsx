import { useMessages } from '@aster/i18n/automation'
import { Checkbox, Description, IconButton, SearchSelect } from '@aster/ui'
import { useState } from 'react'
import { remainingFields, useSelectLabels } from '../choices'
import { writableFields } from './field-values'
import type { Context, Step } from './port'
import { ValueInput } from './value-input'

type Choice = ReturnType<typeof writableFields>[number]

function ValueRow({
  choice,
  value,
  disabled,
  showErrors,
  focusRequest,
  onChange,
  onRemove,
}: {
  readonly choice: Choice | undefined
  readonly value: unknown
  readonly disabled: boolean
  readonly showErrors: boolean
  readonly focusRequest: object | undefined
  readonly onChange: (value: unknown) => void
  readonly onRemove: () => void
}) {
  const t = useMessages()
  const name = choice?.field.name ?? t('valueUnavailable')
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="flex w-full min-w-0 flex-col gap-2">
        {!choice && <Description>{t('valueStaleField')}</Description>}
        {choice && (value !== null || choice.required) && (
          <ValueInput
            field={choice.field}
            value={value}
            required={choice.required}
            showErrors={showErrors}
            disabled={disabled}
            focusRequest={focusRequest}
            onChange={(input) => {
              onChange(input)
            }}
          />
        )}
        {choice && !choice.required && (
          <Checkbox
            label={t('valueClear', { name })}
            checked={value === null}
            disabled={disabled}
            onCheckedChange={(clear) => {
              onChange(clear ? null : undefined)
            }}
          />
        )}
      </div>
      <IconButton
        icon="X"
        label={t('valueRemove', { name })}
        disabled={disabled}
        onClick={onRemove}
      />
    </div>
  )
}

export function Values({
  context,
  typeId,
  values,
  disabled,
  showErrors = true,
  onChange,
}: {
  readonly context: Context
  readonly typeId: string | undefined
  readonly values: Step['values']
  readonly disabled: boolean
  readonly showErrors?: boolean
  readonly onChange: (values: NonNullable<Step['values']>) => void
}) {
  const t = useMessages()
  const labels = useSelectLabels()
  const [focus, setFocus] = useState<{ readonly id?: string }>()
  const choices = writableFields(context, typeId)
  const entries = Object.entries(values ?? {})
  const fields = remainingFields(
    choices.map(({ field }) => field),
    entries.map(([id]) => ({ id })),
  )

  function change(id: string, value: unknown) {
    // Keep a newly selected, unfinished field visible to the unsaved-changes check.
    onChange({ ...values, [id]: value === undefined ? {} : value })
  }
  function remove(id: string) {
    onChange(Object.fromEntries(entries.filter(([key]) => key !== id)))
    setFocus({})
  }
  return (
    <>
      {entries.map(([id, value]) => (
        <ValueRow
          key={id}
          choice={choices.find(({ field }) => field.id === id)}
          value={value}
          disabled={disabled}
          showErrors={showErrors}
          focusRequest={focus?.id === id ? focus : undefined}
          onChange={(input) => {
            change(id, input)
          }}
          onRemove={() => {
            remove(id)
          }}
        />
      ))}
      {choices.length === 0 && typeId !== undefined && typeId !== '' && (
        <Description>{t('valueNone')}</Description>
      )}
      {fields.length > 0 && entries.length < 80 && (
        <SearchSelect
          label={t('valueAddField')}
          labelHidden
          placeholder={t('valueAddField')}
          value={null}
          items={fields}
          labels={labels}
          disabled={disabled}
          restoreFocus={false}
          focusRequest={focus?.id === undefined ? focus : undefined}
          onValueChange={(choice) => {
            if (!choice) return
            change(choice.id, undefined)
            setFocus({ id: choice.id })
          }}
        />
      )}
    </>
  )
}
