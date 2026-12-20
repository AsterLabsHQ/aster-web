import {
  Button,
  FilterEnd,
  FilterGroupBox,
  FilterLayout,
  IconButton,
  Select,
} from '@aster/ui'
import { useId, useState } from 'react'
import {
  addCondition,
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
import { Condition } from './condition'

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

type Target = {
  row?: string | undefined
  fresh?: boolean
  group?: string | undefined
}
function destination(item?: DraftCondition | DraftGroup): Target {
  if (item && 'conditions' in item)
    return { row: item.conditions[0]?.id, group: item.id }
  return { row: item?.id }
}

function initial({ filter, itemId, maxConditions }: PanelProps, id: string) {
  const item =
    itemId === undefined
      ? filter.items[0]
      : filter.items.find((i) => i.id === itemId)
  if (!item && itemId === undefined && maxConditions > 0) {
    return {
      draft: addCondition(filter, { id }),
      focus: { row: id, fresh: true },
    }
  }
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
      size="sm"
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
  }>(() => initial(props, prefix))
  function update(next: DraftFilter, target?: Target) {
    setPanel({ draft: next, focus: target })
    const result = toFilter(next)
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
  function add(group?: DraftGroup) {
    if (room < 1) return
    const { id } = reserveIds()
    update(addCondition(draft, { id }, group?.id), { row: id, fresh: true })
  }
  function addGroup() {
    if (room < 2) return
    const { id, row } = reserveIds()
    const group: DraftGroup = { id, match: 'all', conditions: [{ id: row }] }
    update({ ...draft, items: [...draft.items, group] }, { row, fresh: true })
  }
  function clear() {
    update({ match: 'all', items: [] }, {})
  }
  function remove(id: string, group?: DraftGroup) {
    const list = group?.conditions ?? draft.items
    const index = list.findIndex((item) => item.id === id)
    const next =
      list.at(index + 1) ?? (index > 0 ? list.at(index - 1) : undefined)
    update(
      removeItem(draft, id),
      next ? destination(next) : { group: group?.id },
    )
  }
  function edit(row: DraftCondition) {
    update(replaceCondition(draft, row))
  }
  function condition(row: DraftCondition, group?: DraftGroup) {
    const target = focus?.row === row.id ? focus : undefined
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
        fresh={target?.fresh === true}
        focus={target}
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
          focus && focus.row === undefined && focus.group === group?.id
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
