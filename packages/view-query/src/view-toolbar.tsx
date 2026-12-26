import {
  FilterToolbar,
  usePendingValue,
  formatCalendarDate,
  type FilterToolbarTarget,
} from '@aster/ui'
import { useState, type ReactNode } from 'react'
import {
  countConditions,
  filterKey,
  isUnknown,
  removeItem,
  toFilter,
  type FilterCondition,
  type ViewDates,
  type ViewField,
  type ViewQuery,
  type ViewFilter,
} from './model'
import { OrderPanel, type OrderLabels } from './order-panel'
import { FilterPanel } from './panel'
import { periodKey, type PanelLabels } from './panel-labels'

export type ViewQueryLabels = PanelLabels & {
  readonly order: OrderLabels
  readonly formatNumber: (value: string) => string
  readonly countText: (count: number) => string
  readonly filter: string
  readonly filterCount: (count: number) => string
  readonly searchLabel: string
  readonly searchClear: string
  readonly searchPlaceholder: string
  readonly busy: string
  readonly or: string
  readonly moreText: (n: number) => string
  readonly moreLabel: (n: number) => string
  readonly groupCount: (match: 'all' | 'any', n: number) => string
  readonly valueCount: (
    operator: 'anyOf' | 'noneOf' | 'allOf',
    n: number,
    first: string | undefined,
  ) => string
  readonly chipIs: string
  readonly chipIsNot: string
  readonly removeChip: (name: string) => string
  readonly rollingDays: (kind: 'last' | 'next', days: number) => string
  readonly joinValues: (values: readonly string[]) => string
}
export type ViewToolbarProps = {
  readonly label: string
  readonly fields: readonly ViewField[]
  readonly query: ViewQuery
  readonly onQueryChange: (query: ViewQuery) => void
  readonly labels: ViewQueryLabels
  readonly dates: ViewDates
  readonly maxConditions: number
  readonly singleGroup?: boolean | undefined
  // Stands below the grouping.
  readonly groupHint?: string | undefined
  readonly busy?: boolean | undefined
  readonly trailing?: ReactNode
}

function describe(
  row: FilterCondition,
  field: ViewField,
  labels: ViewQueryLabels,
) {
  const op = labels.operator(row.operator)
  if ('text' in row) return [op, row.text].join(' ')
  if ('number' in row) return [op, labels.formatNumber(row.number)].join(' ')
  if ('day' in row)
    return [
      op,
      row.day.kind === 'today'
        ? labels.today
        : formatCalendarDate(row.day.date),
    ].join(' ')
  if ('start' in row)
    return [
      op,
      labels.formatRange(
        formatCalendarDate(row.start),
        formatCalendarDate(row.end),
      ),
    ].join(' ')
  if ('period' in row) {
    const p = row.period
    return [
      op,
      p.kind === 'calendar'
        ? labels.periods(periodKey(p))
        : labels.rollingDays(p.kind, p.days),
    ].join(' ')
  }
  if ('values' in row) {
    const { type } = field
    const names = row.values.map((v) =>
      v.kind === 'me'
        ? labels.me
        : type.kind === 'people'
          ? type.people.find(v.id)?.label
          : type.kind === 'options'
            ? type.options.find((choice) => choice.id === v.id)?.label
            : undefined,
    )
    const known = names.filter((n) => n !== undefined)
    if (names.length > 2 || known.length !== names.length)
      return labels.valueCount(
        row.operator,
        names.length,
        names.length > 2 ? known[0] : undefined,
      )
    const verb =
      row.operator === 'anyOf'
        ? labels.chipIs
        : row.operator === 'noneOf'
          ? labels.chipIsNot
          : op
    return [verb, labels.joinValues(known)].join(' ')
  }
  return op
}

function chipLabel(
  item: ViewFilter['items'][number],
  fields: readonly ViewField[],
  labels: ViewQueryLabels,
) {
  if ('conditions' in item)
    return { text: labels.groupCount(item.match, item.conditions.length) }
  const field = fields.find((f) => f.id === item.fieldId)
  if (!field) return { text: labels.unknownField, invalid: true }
  if (isUnknown(item, field))
    return { field: field.label, text: labels.unknownValue, invalid: true }
  return { field: field.label, text: describe(item, field, labels) }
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
  groupHint,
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
            groupHint={groupHint}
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
