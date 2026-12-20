import {
  FilterRow,
  IconButton,
  SearchSelect,
  Select,
  type Choice,
} from '@aster/ui'
import { useState } from 'react'
import {
  changeField,
  changeOperator,
  isUnknown,
  operators,
  type DraftCondition,
  type ViewDates,
  type ViewField,
} from './model'
import type { PanelLabels } from './panel-labels'
import { ConditionValue } from './value'

type RowProps = {
  row: DraftCondition
  fields: readonly ViewField[]
  labels: PanelLabels
  dates: ViewDates
  grouped: boolean
  closed: boolean
  focus: object | undefined
  valueFocus: object | undefined
  onCancel: (() => void) | undefined
  onChange: (row: DraftCondition) => void
  onRemove: (() => void) | undefined
}
export function fieldChoice(field: ViewField): Choice {
  return { kind: 'option', id: field.id, label: field.label, icon: field.icon }
}

export function filterChoices(fields: readonly ViewField[]) {
  return fields.filter((item) => item.filterable).map(fieldChoice)
}

export function Condition({
  row,
  fields,
  labels,
  dates,
  grouped,
  closed,
  focus,
  valueFocus,
  onCancel,
  onChange,
  onRemove,
}: RowProps) {
  const field = fields.find((item) => item.id === row.fieldId)
  const unknown = isUnknown(row, field)
  const name = field?.label ?? (unknown ? labels.unknownField : labels.field)
  const [transfer, setTransfer] = useState(valueFocus)
  const remove = onRemove && (
    <IconButton
      icon="X"
      label={labels.removeCondition(name)}
      onClick={onRemove}
      focusRequest={unknown ? focus : undefined}
    />
  )
  if (unknown)
    return (
      <FilterRow
        field={
          field
            ? [field.label, labels.unknownValue].join(' ')
            : labels.unknownField
        }
        invalid
        grouped={grouped}
        enter={false}
        remove={remove}
      />
    )
  function choose(value: Choice | null) {
    const next = fields.find((item) => item.id === value?.id)
    if (next && next.id !== row.fieldId) {
      const changed = changeField(row, field, next)
      if (changed.operator !== 'empty' && changed.operator !== 'notEmpty')
        setTransfer({})
      onChange(changed)
    }
  }
  const ops = field ? operators(field) : []
  function select(value: string) {
    setTransfer(undefined)
    const op = ops.find((item) => item === value)
    if (op) onChange(changeOperator(row, op))
  }
  function toggle(open: boolean) {
    if (open) setTransfer(undefined)
  }
  const picker = (
    <SearchSelect
      labelHidden
      label={labels.field}
      labels={labels.fieldPicker}
      items={filterChoices(fields)}
      value={field ? fieldChoice(field) : null}
      placeholder={labels.chooseField}
      defaultOpen={!!onCancel}
      onDismiss={onCancel}
      onOpenChange={toggle}
      restoreFocus={!transfer}
      focusRequest={focus}
      onValueChange={choose}
    />
  )
  function option(op: (typeof ops)[number]) {
    return { value: op, label: labels.operator(op) }
  }
  const operator = field && (
    <Select
      labelHidden
      label={labels.fieldOperator(name)}
      options={ops.map(option)}
      value={row.operator ?? ''}
      onValueChange={select}
    />
  )
  const value = field && (
    <ConditionValue
      key={field.id}
      field={field}
      row={row}
      label={labels.value(name)}
      dates={dates}
      labels={labels}
      focus={transfer}
      closed={closed}
      onChange={onChange}
    />
  )
  return (
    <FilterRow
      field={picker}
      operator={operator}
      value={value}
      grouped={grouped}
      enter={!!onCancel}
      remove={remove}
    />
  )
}
