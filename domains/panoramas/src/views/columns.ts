import type { CellContent, GridColumn } from '@aster/grid'
import type { useMessages } from '@aster/i18n/panoramas'
import type { ViewSort } from '@aster/view-query'
import type {
  Column,
  PanoramaItem,
  PanoramaView,
  Place,
  SourceType,
} from '../data/api'
import { mayRemove } from '../context'
import { placeOf } from './pages'
import { toggleSort } from './query'

type Say = ReturnType<typeof useMessages>
export type Row = {
  readonly item: PanoramaItem
  readonly type: SourceType | undefined
  readonly values: ReadonlyMap<string, unknown>
  readonly display: ReadonlyMap<string, string>
}

export function projected(item: PanoramaItem, type?: SourceType): Row {
  return {
    item,
    type,
    values: new Map(Object.entries(item.record.values)),
    display: new Map(Object.entries(item.displayValues ?? {})),
  }
}

type Tag = Extract<CellContent, { kind: 'options' }>
type Hue = Tag['options'][number]['hue']
const hues: readonly Hue[] = [
  'gray',
  'blue',
  'green',
  'orange',
  'purple',
  'teal',
  'red',
  'yellow',
]
function tag(t: Say, label: string, hue: Hue, done = false): Tag {
  return {
    kind: 'options',
    options: [{ label, hue, variant: done ? 'solid' : 'subtle' }],
    overflowText: (count) => t('gridMore', { count }),
    overflowLabel: (count) => t('gridMoreLabel', { count }),
  }
}
function status(t: Say, { item }: Row): CellContent {
  const name = item.statusName ?? item.record.statusName
  if (name === undefined) return { kind: 'empty' }
  const category = item.statusCategory ?? item.record.statusCategory
  const color = item.statusColor ?? item.record.statusColor
  const hue =
    hues.find((value) => value === color) ??
    (category === 'done'
      ? 'green'
      : category === 'in_progress'
        ? 'blue'
        : 'gray')
  return tag(t, name, hue, category === 'done')
}

function mark(t: Say, { item, type }: Row): CellContent {
  const name = item.typeName
  const badge = tag(t, name, 'gray')
  return type
    ? {
        ...badge,
        marks: [
          { label: name, icon: type.isTask ? 'ListTodo' : 'CircleCheck' },
        ],
      }
    : badge
}

function fieldKind(column: Column, { item, type }: Row) {
  const mapping = column.mappings?.find(
    ({ projectId, typeId }) =>
      projectId === item.project.id && typeId === item.record.typeId,
  )
  const field = type?.fields.find((one) => one.id === mapping?.fieldId)
  return column.operationsKind ?? field?.formula?.resultKind ?? field?.kind
}

// Display labels win even for numbers. A raw string without a known kind can be an ID.
export function mappedValue(
  column: Column,
  row: Row,
): string | boolean | null | undefined {
  const label = row.display.get(column.id)
  if (label !== undefined) return label
  const value = row.values.get(column.id)
  if (value === undefined) return
  if (typeof value === 'boolean' || typeof value === 'number')
    return typeof value === 'boolean' ? value : String(value)
  const kind = fieldKind(column, row)
  if (
    typeof value === 'string' &&
    (kind === 'text' ||
      kind === 'url' ||
      kind === 'date' ||
      kind === 'number' ||
      kind === 'percentage')
  )
    return value
  if (
    kind === 'tags' &&
    Array.isArray(value) &&
    value.every((one) => typeof one === 'string')
  )
    return value.join(', ')
  return null
}

type Layout = {
  readonly view: PanoramaView
  readonly group: string | undefined
  readonly sort: ViewSort | undefined
  readonly onSort: (sort: ViewSort) => void
  readonly onOpen: (place: Place) => void
  readonly onRemove: (item: PanoramaItem) => void
  readonly widths: ReadonlyMap<string, number>
}

function mappedWidth(kind: Column['operationsKind']) {
  switch (kind) {
    case 'boolean':
      return 96
    case 'select':
      return 108
    case 'number':
    case 'percentage':
      return 124
    case 'date':
      return 140
    case 'text':
    case undefined:
      return 220
  }
}

export function columnsFor(
  t: Say,
  { view, group, sort, onSort, onOpen, onRemove, widths }: Layout,
) {
  function column(
    id: string,
    header: string,
    width: number,
    cell: (row: Row) => CellContent,
  ): GridColumn<Row> {
    return {
      id,
      header,
      cell,
      width: widths.get(id) ?? width,
      minWidth: 96,
      maxWidth: 560,
    }
  }
  function link(row: Row, text: string): CellContent {
    return {
      kind: 'link',
      text,
      onOpen: () => {
        onOpen(placeOf(row.item))
      },
    }
  }
  const title = column('title', t('panoGridTitle'), 340, (row) =>
    link(row, row.item.record.title),
  )
  const result: GridColumn<Row>[] = [
    { ...title, rowHeader: true, pinned: 'start', minWidth: 180 },
    column('type', t('panoGridType'), 148, (row) => mark(t, row)),
  ]
  function mapped(field: Column, grouped: boolean) {
    function cell(row: Row): CellContent {
      if (grouped) {
        const groupValue = row.item.groupValue
        const text =
          groupValue === undefined
            ? t('panoGridNoGroup')
            : field.operationsKind === 'boolean'
              ? t(groupValue === 'true' ? 'itemsYes' : 'itemsNo')
              : groupValue
        return tag(t, text, 'gray')
      }
      const value = mappedValue(field, row)
      if (value === undefined) return { kind: 'empty' }
      if (value === null) return link(row, t('createOpen'))
      if (typeof value === 'boolean')
        return { kind: 'text', text: t(value ? 'itemsYes' : 'itemsNo') }
      if (field.operationsKind === 'date') return { kind: 'date', text: value }
      return { kind: 'text', text: value }
    }
    const heading = grouped
      ? t('panoGridGroupName', { name: field.name })
      : field.name
    const config = column(
      'mapped:' + field.id,
      heading,
      mappedWidth(field.operationsKind),
      cell,
    )
    if (field.operationsKind === undefined) return config
    return {
      ...config,
      ...(field.id === sort?.fieldId && { sort: sort.direction }),
      onSort: () => {
        onSort(toggleSort(field.id, sort))
      },
    }
  }
  // The cursor supplies group values in order, without totals for group headers.
  const fields = view.columns ?? []
  const grouped = fields.find(
    (one) => one.id === group && one.operationsKind !== undefined,
  )
  if (grouped) result.push(mapped(grouped, true))
  result.push(
    column('project', t('project'), 220, ({ item }) => ({
      kind: 'text',
      text: item.project.name,
    })),
    column('status', t('panoGridStatus'), 124, (row) => status(t, row)),
    ...fields
      .filter((field) => field !== grouped)
      .map((field) => mapped(field, false)),
  )
  if (mayRemove(view))
    result.push(
      column('actions', t('panoGridActions'), 180, ({ item }) => ({
        kind: 'link',
        text: t('panoGridRemoveItem'),
        onOpen: () => {
          onRemove(item)
        },
      })),
    )
  return result
}
