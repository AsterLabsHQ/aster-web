import {
  Box,
  Button,
  ErrorMessage,
  FilterLayout,
  IconButton,
  ReorderList,
  SearchList,
  SearchSelect,
  Select,
  type Choice,
  type ReorderLabels,
} from '@aster/ui'
import { useState } from 'react'
import { fieldChoice } from './condition'
import type { ViewField, ViewQuery } from './model'
import {
  applyOrder,
  orderChoices,
  orderRows,
  type Mode,
  type OrderRow,
} from './order'
import type { PanelLabels } from './panel-labels'

type Directions = {
  text: string
  number: string
  date: string
  options: string
}
export type OrderLabels = {
  sort: string
  group: string
  addSort: string
  addGroup: string
  sortLimit: string
  groupLimit: string
  sortCount: (count: number) => string
  groupingCount: (count: number) => string
  remove: (name: string) => string
  direction: (name: string) => string
  ascending: Directions
  descending: Directions
  reorder: ReorderLabels
}

function initial(query: ViewQuery, mode: Mode) {
  const rows = orderRows(query, mode)
  return { rows, focus: rows[0] && fieldTarget(rows[0]), next: rows.length }
}

type Target = { kind: 'field' | 'direction'; id: string } | { kind: 'add' }

function fieldTarget(row: OrderRow): Target {
  return { kind: 'field', id: row.id }
}

export function OrderPanel({
  mode,
  singleGroup,
  groupHint,
  fields,
  labels,
  query,
  onQueryChange,
}: {
  mode: Mode
  singleGroup?: boolean | undefined
  groupHint?: string | undefined
  fields: readonly ViewField[]
  labels: PanelLabels & { order: OrderLabels }
  query: ViewQuery
  onQueryChange: (query: ViewQuery) => void
}) {
  const copy = labels.order
  const sorting = mode === 'sort'
  const single = !sorting && singleGroup === true
  const [{ rows, focus, next }, setDraft] = useState<{
    rows: readonly OrderRow[]
    focus: Target | undefined
    next: number
  }>(() => initial(query, mode))
  function update(items: readonly OrderRow[], target?: Target, nextId = next) {
    setDraft({ rows: items, focus: target, next: nextId })
    const result = applyOrder(query, mode, items)
    const key = JSON.stringify(orderRows(result, mode))
    if (key !== JSON.stringify(orderRows(query, mode))) onQueryChange(result)
  }
  const pending: OrderRow = { id: String(next), direction: 'ascending' }
  function add() {
    setDraft({
      rows: [...rows, pending],
      focus: fieldTarget(pending),
      next: next + 1,
    })
  }
  function choices(row?: OrderRow) {
    return orderChoices(fields, mode, rows, row).map(fieldChoice)
  }
  function first(choice: Choice) {
    update(
      [{ ...pending, fieldId: choice.id }],
      sorting
        ? { id: pending.id, kind: 'direction' }
        : single
          ? fieldTarget(pending)
          : { kind: 'add' },
      next + 1,
    )
  }
  if (rows.length === 0)
    return (
      <SearchList
        label={labels.field}
        labels={labels.fieldPicker}
        items={choices()}
        onValueChange={first}
      />
    )
  function itemFor(row: OrderRow) {
    const field = fields.find((item) => item.id === row.fieldId)
    const unknown = row.fieldId !== undefined && !field
    return {
      id: row.id,
      name: field?.label ?? (unknown ? labels.unknownField : labels.field),
      disabled: unknown,
      row,
      field,
    }
  }
  const items = rows.map(itemFor)
  function reorder(ordered: readonly (typeof items)[number][]) {
    update(ordered.map((item) => item.row))
  }
  function render({ row, field, name, disabled }: (typeof items)[number]) {
    const request =
      focus && focus.kind !== 'add' && focus.id === row.id ? focus : undefined
    function cancel() {
      update(
        rows.filter((item) => item !== row),
        { kind: 'add' },
      )
    }
    function remove() {
      const index = rows.indexOf(row)
      const remaining = rows.filter((item) => item !== row)
      const neighbor = remaining.at(index) ?? remaining.at(index - 1)
      update(remaining, neighbor && fieldTarget(neighbor))
    }
    function replace(changed: OrderRow) {
      update(rows.map((item) => (item === row ? changed : item)))
    }
    function pick(choice: Choice | null) {
      if (choice) replace({ ...row, fieldId: choice.id })
    }
    function direction(value: string) {
      if (value === 'ascending' || value === 'descending')
        replace({ ...row, direction: value })
    }
    const kind = field?.type.kind
    function label(direction: Directions) {
      switch (kind) {
        case 'date':
          return direction.date
        case 'options':
          return direction.options
        case 'number':
          return direction.number
        case undefined:
        case 'people':
        case 'text':
          return direction.text
      }
    }
    function options() {
      return [
        { value: 'ascending', label: label(copy.ascending) },
        { value: 'descending', label: label(copy.descending) },
      ]
    }
    return (
      <>
        <Box className="w-full min-w-0">
          {disabled ? (
            <ErrorMessage>{name}</ErrorMessage>
          ) : (
            <SearchSelect
              labelHidden
              label={labels.field}
              labels={labels.fieldPicker}
              items={choices(row)}
              value={field ? fieldChoice(field) : null}
              placeholder={labels.chooseField}
              defaultOpen={!field}
              focusRequest={request?.kind === 'field' ? request : undefined}
              onDismiss={field ? undefined : cancel}
              onValueChange={pick}
            />
          )}
        </Box>
        {sorting && !disabled && (
          <Box className="w-full min-w-0">
            {field && (
              <Select
                labelHidden
                label={copy.direction(name)}
                focusRequest={
                  request?.kind === 'direction' ? request : undefined
                }
                options={options()}
                value={row.direction}
                onValueChange={direction}
              />
            )}
          </Box>
        )}
        <IconButton
          icon="X"
          label={copy.remove(name)}
          onClick={remove}
          focusRequest={disabled ? request : undefined}
        />
      </>
    )
  }
  if (single)
    return (
      <FilterLayout hint={groupHint}>
        {items.map((item) => (
          <Box key={item.id} className="flex items-center gap-2">
            {render(item)}
          </Box>
        ))}
      </FilterLayout>
    )
  const full = rows.length >= 3
  const foot = (
    <Button
      size="sm"
      variant="ghost"
      icon="Plus"
      disabled={full}
      focusRequest={focus?.kind === 'add' ? focus : undefined}
      onClick={add}
    >
      {sorting ? copy.addSort : copy.addGroup}
    </Button>
  )
  return (
    <FilterLayout
      foot={foot}
      hint={full ? (sorting ? copy.sortLimit : copy.groupLimit) : undefined}
    >
      <ReorderList
        items={items}
        renderRow={render}
        onReorder={reorder}
        labels={copy.reorder}
      />
    </FilterLayout>
  )
}
