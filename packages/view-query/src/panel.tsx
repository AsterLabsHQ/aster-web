import {
  Button,
  FilterEnd,
  FilterGroupBox,
  FilterLayout,
  IconButton,
  SearchList,
  Select,
  type Choice,
} from '@aster/ui'
import { useId, useState } from 'react'
import { canSendFilter } from './number-input'
import {
  addCondition,
  changeField,
  remainingConditions,
  filterKey,
  isUnknown,
  removeItem,
  replaceCondition,
  toFilter,
  type DraftCondition,
  type DraftFilter,
  type DraftGroup,
  type ViewDates,
  type ViewField,
  type ViewFilter,
} from './model'
import type { PanelLabels } from './panel-labels'
import { Condition, filterChoices } from './condition'

type PanelProps = {
  fields: readonly ViewField[]
  dates: ViewDates
  labels: PanelLabels
  maxConditions: number
  filter: ViewFilter
  sent: string
  onFilterChange: (filter: ViewFilter) => void
  itemId?: string | undefined
  onRemove?: (() => void) | undefined
  open: boolean
}

type Target =
  | { kind: 'field' | 'value' | 'newGroup'; row: string }
  | { kind: 'addCondition'; group?: string | undefined }
  | { kind: 'addGroup' }

function destination(item?: DraftCondition | DraftGroup): Target {
  if (!item) return { kind: 'addCondition' }
  if ('conditions' in item) {
    const row = item.conditions[0]
    return row
      ? { kind: 'field', row: row.id }
      : { kind: 'addCondition', group: item.id }
  }
  return { kind: 'field', row: item.id }
}

function initial({ filter, itemId }: PanelProps) {
  const item =
    itemId === undefined
      ? filter.items[0]
      : filter.items.find((i) => i.id === itemId)
  return { draft: filter, focus: destination(item) }
}

function Match({
  labels,
  value,
  onChange,
}: {
  labels: PanelLabels
  value: ViewFilter['match']
  onChange: (value: ViewFilter['match']) => void
}) {
  function options() {
    return [
      { value: 'all', label: labels.matchAll },
      { value: 'any', label: labels.matchAny },
    ]
  }
  function select(next: string) {
    if (next === 'all' || next === 'any') onChange(next)
  }
  return (
    <Select
      labelHidden
      label={labels.match}
      options={options()}
      value={value}
      onValueChange={select}
    />
  )
}

export function FilterPanel(props: PanelProps) {
  const {
    itemId,
    sent,
    labels,
    fields,
    dates,
    open,
    onRemove,
    onFilterChange,
    maxConditions,
  } = props
  const prefix = useId()
  const [nextId, setNextId] = useState(1)
  const [{ draft, focus }, setPanel] = useState<{
    draft: DraftFilter
    focus: Target | undefined
  }>(() => initial(props))
  function update(next: DraftFilter, target?: Target) {
    setPanel({ draft: next, focus: target })
    const result = toFilter(next)
    if (!canSendFilter(result)) return
    const key = filterKey(result)
    if (key !== sent) {
      onFilterChange(result)
    }
  }
  const room = remainingConditions(draft, maxConditions)
  // A saved filter can have ids from an earlier page with the same React prefix.
  function reserveIds() {
    const used = new Set(
      draft.items.flatMap((item) =>
        'conditions' in item
          ? [item.id, ...item.conditions.map((row) => row.id)]
          : [item.id],
      ),
    )
    let index = nextId
    while (
      used.has(prefix + String(index)) ||
      used.has(prefix + String(index + 1))
    )
      index++
    setNextId(index + 2)
    return { id: prefix + String(index), row: prefix + String(index + 1) }
  }
  function first(choice: Choice) {
    const field = fields.find((item) => item.id === choice.id)
    if (!field || room < 1) return
    const { id } = reserveIds()
    update(addCondition(draft, changeField({ id }, undefined, field)), {
      row: id,
      kind: 'value',
    })
  }
  function listLabels() {
    return room < 1
      ? { ...labels.fieldPicker, empty: labels.limit(maxConditions) }
      : labels.fieldPicker
  }
  if (itemId === undefined && draft.items.length === 0)
    return (
      <SearchList
        label={labels.field}
        labels={listLabels()}
        items={room < 1 ? [] : filterChoices(fields)}
        onValueChange={first}
      />
    )
  function add(group?: DraftGroup) {
    if (room < 1) return
    const { id } = reserveIds()
    update(addCondition(draft, { id }, group?.id), { row: id, kind: 'field' })
  }
  function addGroup() {
    if (room < 2) return
    const { id, row } = reserveIds()
    const group: DraftGroup = { id, match: 'all', conditions: [{ id: row }] }
    update(
      { ...draft, items: [...draft.items, group] },
      { row, kind: 'newGroup' },
    )
  }
  function clear() {
    update({ match: 'all', items: [] })
  }
  function remove(id: string, group?: DraftGroup) {
    const list = group?.conditions ?? draft.items
    const index = list.findIndex((item) => item.id === id)
    const next =
      list.at(index + 1) ?? (index > 0 ? list.at(index - 1) : undefined)
    update(
      removeItem(draft, id),
      next ? destination(next) : { kind: 'addCondition', group: group?.id },
    )
  }
  function edit(row: DraftCondition) {
    update(replaceCondition(draft, row))
  }
  function condition(row: DraftCondition, group?: DraftGroup) {
    const target =
      focus && 'row' in focus && focus.row === row.id ? focus : undefined
    function cancel() {
      if (group && target?.kind === 'newGroup')
        update(removeItem(draft, group.id), { kind: 'addGroup' })
      else
        update(removeItem(draft, row.id), {
          kind: 'addCondition',
          group: group?.id,
        })
    }
    function discard() {
      remove(row.id, group)
    }
    return (
      <Condition
        key={row.id}
        row={row}
        fields={fields}
        labels={labels}
        dates={dates}
        grouped={!!group}
        closed={!open}
        focus={target?.kind === 'value' ? undefined : target}
        valueFocus={target?.kind === 'value' ? target : undefined}
        onCancel={row.fieldId === undefined ? cancel : undefined}
        onChange={edit}
        onRemove={itemId === row.id ? undefined : discard}
      />
    )
  }
  function addButton(group?: DraftGroup) {
    function append() {
      add(group)
    }
    return (
      <Button
        size="sm"
        variant="ghost"
        icon="Plus"
        focusRequest={
          focus?.kind === 'addCondition' && focus.group === group?.id
            ? focus
            : undefined
        }
        disabled={room < 1}
        onClick={append}
      >
        {labels.addCondition}
      </Button>
    )
  }
  function render(item: DraftGroup | DraftCondition) {
    if (!('conditions' in item)) return condition(item)
    const group = item
    function matchGroup(match: ViewFilter['match']) {
      update({
        ...draft,
        items: draft.items.map((i) =>
          i.id === group.id ? { ...group, match } : i,
        ),
      })
    }
    function discard() {
      remove(group.id)
    }
    const match = (
      <Match labels={labels} value={group.match} onChange={matchGroup} />
    )
    return (
      <FilterGroupBox
        key={group.id}
        match={match}
        remove={
          itemId === undefined && (
            <IconButton icon="X" label={labels.removeGroup} onClick={discard} />
          )
        }
        add={addButton(group)}
      >
        {group.conditions.map((row) => condition(row, group))}
      </FilterGroupBox>
    )
  }
  function match(match: ViewFilter['match']) {
    update({ ...draft, match })
  }
  const visible =
    itemId === undefined
      ? draft.items
      : draft.items.filter((item) => item.id === itemId)
  const head = itemId === undefined && visible.length > 1 && (
    <Match labels={labels} value={draft.match} onChange={match} />
  )
  const item = visible[0]
  const focusRemove =
    item &&
    !('conditions' in item) &&
    isUnknown(
      item,
      fields.find((f) => f.id === item.fieldId),
    )
  const foot =
    itemId === undefined ? (
      <>
        {addButton()}
        <Button
          size="sm"
          variant="ghost"
          icon="Plus"
          disabled={room < 2}
          focusRequest={focus?.kind === 'addGroup' ? focus : undefined}
          onClick={addGroup}
        >
          {labels.addGroup}
        </Button>
        <FilterEnd>
          <Button size="sm" variant="ghost" onClick={clear}>
            {labels.clearAll}
          </Button>
        </FilterEnd>
      </>
    ) : (
      <FilterEnd>
        <Button
          size="sm"
          variant="ghost"
          focusRequest={focusRemove === true ? focus : undefined}
          onClick={onRemove}
        >
          {labels.removeItem}
        </Button>
      </FilterEnd>
    )
  return (
    <FilterLayout
      head={head}
      foot={foot}
      hint={
        room < 1 &&
        (itemId === undefined || visible.some((i) => 'conditions' in i))
          ? labels.limit(maxConditions)
          : room === 1 && itemId === undefined
            ? labels.groupLimit
            : undefined
      }
    >
      {visible.map(render)}
    </FilterLayout>
  )
}
