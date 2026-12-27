import { useMessages } from '@aster/i18n/automation-events'
import { Button, Description, FormGroup, IconButton } from '@aster/ui'
import { useState } from 'react'
import type { TriggerProps } from '../entry'
import type { CollectionFilter } from '../schedule'
import { PlanCalendar } from './calendar'
import { Filter, newFilter } from './filters'
import { WhenType } from './parts'

export function CollectionScheduled(control: TriggerProps) {
  const t = useMessages()
  const { context, value, onChange, disabled, showErrors } = control
  const { collection } = value
  const filters = collection?.filters ?? []
  const [rows, setRows] = useState(() => ({
    keys: filters.map((_, index) => index),
    next: filters.length,
  }))
  const [focus, setFocus] = useState<{ readonly row: number }>()
  if (!collection) return null

  function change(next: readonly CollectionFilter[]) {
    if (!collection) return
    const { filters: _previous, ...calendar } = collection
    onChange({
      ...value,
      collection: { ...calendar, ...(next.length > 0 && { filters: next }) },
    })
  }

  function remove(index: number) {
    const rest = filters.toSpliced(index, 1)
    setRows({ ...rows, keys: rows.keys.toSpliced(index, 1) })
    change(rest)
    setFocus({ row: Math.min(index, rest.length - 1) })
  }

  return (
    <>
      <WhenType control={control} />
      <PlanCalendar
        value={collection}
        disabled={disabled}
        showErrors={showErrors}
        onChange={(schedule) => {
          onChange({
            ...value,
            collection: {
              ...schedule,
              ...(collection.filters && { filters: collection.filters }),
            },
          })
        }}
      />
      <Description>{t('planFilters')}</Description>
      {filters.map((filter, index) => (
        <FormGroup
          key={rows.keys.at(index)}
          label={t('planFilter', { position: index + 1 })}
          action={
            <IconButton
              icon="X"
              disabled={disabled}
              label={t('planRemoveFilter', { position: index + 1 })}
              onClick={() => {
                remove(index)
              }}
            />
          }
        >
          <Filter
            context={context}
            value={filter}
            disabled={disabled}
            showErrors={showErrors}
            focusRequest={focus?.row === index ? focus : undefined}
            onChange={(next) => {
              change(filters.with(index, next))
            }}
          />
        </FormGroup>
      ))}
      <div className="flex">
        <Button
          icon="Plus"
          size="sm"
          disabled={
            disabled || filters.length + (context.conditionCount ?? 0) >= 20
          }
          focusRequest={focus?.row === -1 ? focus : undefined}
          onClick={() => {
            setRows({ keys: [...rows.keys, rows.next], next: rows.next + 1 })
            change([...filters, newFilter('status_category')])
            setFocus({ row: filters.length })
          }}
        >
          {t('planAddFilter')}
        </Button>
      </div>
    </>
  )
}
