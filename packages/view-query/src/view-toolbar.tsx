import {
  FilterToolbar,
  usePendingValue,
  type FilterToolbarTarget,
} from '@aster/ui'
import { useState, type ReactNode } from 'react'
import {
  countConditions,
  filterKey,
  removeItem,
  toFilter,
  type ViewDates,
  type ViewField,
  type ViewQuery,
  type ViewFilter,
} from './model'
import { OrderPanel } from './order-panel'
import { FilterPanel } from './panel'
import { chipLabel, type ViewQueryLabels } from './filter-summary'

export type { ViewQueryLabels } from './filter-summary'
export type ViewToolbarProps = {
  readonly label: string
  readonly fields: readonly ViewField[]
  readonly query: ViewQuery
  readonly onQueryChange: (query: ViewQuery) => void
  readonly labels: ViewQueryLabels
  readonly dates: ViewDates
  readonly maxConditions: number
  readonly singleGroup?: boolean | undefined
  readonly busy?: boolean | undefined
  readonly trailing?: ReactNode
}

type Session = {
  target: FilterToolbarTarget
  initial: ViewFilter
  open: boolean
  generation: number
}

export function ViewToolbar({
  label,
  query,
  fields,
  onQueryChange,
  dates,
  maxConditions,
  singleGroup,
  busy,
  labels,
  trailing,
}: ViewToolbarProps) {
  const [session, setSession] = useState<Session | null>(null)
  const submitted = usePendingValue(query.filter, filterKey)
  const sorts = usePendingValue(query.sort, (rows) =>
    JSON.stringify(rows.map(({ fieldId, direction }) => [fieldId, direction])),
  )
  const groups = usePendingValue(query.group, (rows) => JSON.stringify(rows))
  const search = usePendingValue(query.text, (text) => text)
  function currentQuery(): ViewQuery {
    return {
      text: search.current,
      filter: submitted.current,
      sort: sorts.current,
      group: groups.current,
    }
  }
  const current = currentQuery()
  const { filter } = current
  const mode = session?.target.kind
  const outside =
    mode === 'sort'
      ? sorts.external
      : mode === 'group'
        ? groups.external
        : submitted.external
  if (session?.open === true && outside) {
    if (session.target.kind === 'chip') setSession(null)
    else
      setSession({
        ...session,
        initial: filter,
        generation: session.generation + 1,
      })
  }
  const active = session?.open === true ? session.target : null
  const editor = session?.target.kind === 'chip' ? session.target.id : undefined
  const count = countConditions(filter)
  function changeActive(target: FilterToolbarTarget | null) {
    setSession(
      target
        ? {
            target,
            initial: filter,
            open: true,
            generation: (session?.generation ?? 0) + 1,
          }
        : session && { ...session, open: false },
    )
  }
  function changeFilter(next: ViewFilter) {
    submitted.send(next)
    onQueryChange({ ...current, filter: next })
  }
  function remove(id: string) {
    changeActive(null)
    changeFilter(toFilter(removeItem(current.filter, id)))
  }
  function removeEditedItem() {
    if (editor !== undefined) remove(editor)
  }
  // Keep the trigger mounted at the same position throughout an edit.
  const items =
    session?.open === true && editor !== undefined
      ? session.initial.items
      : filter.items
  function makeChip(item: ViewFilter['items'][number]) {
    const chip = chipLabel(item, fields, labels)
    const name =
      chip.field !== undefined ? [chip.field, chip.text].join(' ') : chip.text
    return {
      ...chip,
      id: item.id,
      removeLabel: labels.removeChip(name),
      onRemove: () => {
        remove(item.id)
      },
    }
  }
  const order = labels.order
  const sort = current.sort.length
  const group = current.group.length
  function changeOrder(next: ViewQuery) {
    if (mode === 'sort') sorts.send(next.sort)
    else groups.send(next.group)
    onQueryChange(next)
  }
  function changeText(text: string) {
    search.send(text)
    onQueryChange({ ...current, text })
  }
  return (
    <FilterToolbar
      label={label}
      action={{
        label: labels.filter,
        accessibleLabel: count ? labels.filterCount(count) : labels.filter,
        count: count ? labels.countText(count) : '',
        icon: 'Funnel',
        busyLabel: busy === true ? labels.busy : undefined,
      }}
      sort={{
        label: order.sort,
        accessibleLabel: sort ? order.sortCount(sort) : order.sort,
        count: sort ? labels.countText(sort) : '',
        icon: 'ArrowUpDown',
      }}
      group={
        group > 0 ||
        fields.some(({ groupable }) => groupable) ||
        // Its panel stays with the button that opened it.
        active?.kind === 'group'
          ? {
              label: order.group,
              accessibleLabel: group ? order.groupingCount(group) : order.group,
              count: group ? labels.countText(group) : '',
              icon: 'Rows3',
            }
          : undefined
      }
      chips={items.map(makeChip)}
      separator={filter.match === 'any' ? labels.or : undefined}
      overflowText={labels.moreText}
      overflowLabel={labels.moreLabel}
      search={{
        label: labels.searchLabel,
        clearLabel: labels.searchClear,
        placeholder: labels.searchPlaceholder,
        value: current.text,
        onValueChange: changeText,
      }}
      trailing={trailing}
      active={active}
      onActiveChange={changeActive}
    >
      {session &&
        (mode === 'sort' || mode === 'group' ? (
          <OrderPanel
            key={session.generation}
            mode={mode}
            singleGroup={singleGroup}
            fields={fields}
            labels={labels}
            query={current}
            onQueryChange={changeOrder}
          />
        ) : (
          <FilterPanel
            key={session.generation}
            sent={filterKey(current.filter)}
            open={session.open}
            itemId={editor}
            onRemove={editor === undefined ? undefined : removeEditedItem}
            fields={fields}
            dates={dates}
            labels={labels}
            maxConditions={maxConditions}
            filter={current.filter}
            onFilterChange={changeFilter}
          />
        ))}
    </FilterToolbar>
  )
}
