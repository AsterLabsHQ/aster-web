import type { SearchSignal } from '@aster/ui'
import { columnKind } from './clipboard'
import type { Cell } from './navigation'
import type { CellRange, RangeSource } from './range'
import type {
  GridColumn,
  GridDatesConfig,
  GridOptionsEdit,
  GridPerson,
  GridPersonEdit,
} from './types'
import { rowLimit } from './worker/limits'
import type { ClipboardCell, ClipboardDocument } from './worker/paste'
import { clearValue, type Proposal } from './write'

export { parseClipboard, type ClipboardInput } from './worker/paste'

type Resolver = GridPersonEdit<unknown>['resolve']
type People = ReadonlyMap<string, GridPerson>
type Matches = ReadonlyMap<Resolver, People>
type Conversion = Proposal['value'] | ((people: Matches) => Proposal['value'])

export async function resolvePeople(
  resolvers: ReadonlyMap<Resolver, ReadonlySet<string>>,
  signal: SearchSignal,
): Promise<Matches> {
  const matches = new Map<Resolver, People>()
  await Promise.all(
    Array.from(resolvers, async ([resolve, names]) => {
      try {
        matches.set(resolve, await resolve([...names], signal))
      } catch {
        // Only cells using this directory lack matches.
      }
    }),
  )
  return matches
}

function parts(text: string, multiple: boolean | undefined) {
  return multiple === true
    ? text.split(/[,，、]/).map((item) => item.trim())
    : [text.trim()]
}

function options<Row>(
  edit: GridOptionsEdit<Row>,
  text: string,
  copied: ClipboardCell['value'],
) {
  if (copied === null) return null
  const labels = parts(text, edit.multiple)
  const ids =
    typeof copied === 'string'
      ? [copied]
      : Array.isArray(copied)
        ? copied
        : undefined
  const result: string[] = []
  for (let i = 0; i < (ids?.length ?? labels.length); i++) {
    const id: unknown = ids?.at(i)
    if (
      typeof id === 'string' &&
      edit.choices.some((choice) => choice.id === id)
    ) {
      result.push(id)
      continue
    }
    if (ids && ids.length !== labels.length) return
    const label = labels.at(i)?.toLowerCase()
    const choices = edit.choices.filter(
      (choice) => choice.label.trim().toLowerCase() === label,
    )
    const choice = choices.at(0)
    if (!choice || choices.length !== 1) return
    result.push(choice.id)
  }
  return edit.multiple === true ? result : result.at(0)
}

function convert<Row>(
  column: GridColumn<Row>,
  kind: ClipboardDocument['columns'][number],
  { text, value }: ClipboardCell,
  dates: Pick<GridDatesConfig, 'parse'> | undefined,
  resolvers: Map<Resolver, Set<string>>,
): Conversion {
  const edit = column.edit
  if (!edit) return
  const copied = kind === columnKind(column) ? value : undefined
  if (edit.kind === 'text') {
    const content = typeof copied === 'string' ? copied : text
    return content.replace(/\r\n?|\n/g, ' ')
  }
  if (copied !== undefined && edit.kind !== 'options') return copied
  if (copied === undefined && text === '') return clearValue(edit)
  switch (edit.kind) {
    case 'dateRange':
      return dates?.parse(text)
    case 'options':
      return options(edit, text, copied)
    case 'person': {
      const { resolve } = edit
      const names = parts(text, edit.multiple)
      const requested = resolvers.get(resolve) ?? new Set<string>()
      for (const name of names) requested.add(name)
      resolvers.set(resolve, requested)
      return (people) => {
        const directory = people.get(resolve)
        if (!directory) return
        const matches: GridPerson[] = []
        for (const name of names) {
          const person = directory.get(name)
          if (!person) return
          matches.push(person)
        }
        return edit.multiple === true ? matches : matches.at(0)
      }
    }
  }
}

export function planPaste<Row>(
  source: RangeSource<Row>,
  anchor: Cell,
  range: CellRange | undefined,
  doc: ClipboardDocument,
  dates: Pick<GridDatesConfig, 'parse'> | undefined,
) {
  const top = range?.top ?? anchor.row
  const left = range?.left ?? anchor.column
  if (top < 0 || left < 1 || left > source.columns.length) return
  const width = doc.columns.length
  const height = doc.rows.length
  const tile =
    range !== undefined &&
    range.rows % height === 0 &&
    (range.right - left + 1) % width === 0
  const right = Math.min(
    source.columns.length,
    tile ? range.right : left + width - 1,
  )
  const count = tile ? range.rows : height
  const resolvers = new Map<Resolver, Set<string>>()

  // A repeated block converts each source cell just once per target column.
  const targets: {
    rowIndex: number
    columnIndex: number
    conversion: Conversion
  }[] = []
  const converted = new Map<number, Conversion>()
  let outside = 0
  let bottom = top
  let nextRow = top
  const stop = Math.min(source.rowCount, top + rowLimit)
  let loaded = true
  for (let index = 0; index < count; index++) {
    const row = doc.rows.at(index % height)
    if (!row) continue
    while (loaded && nextRow < stop) {
      const display = source.getRow(nextRow)
      if (!display) loaded = false
      if (display?.kind !== 'group') break
      nextRow++
    }
    if (!loaded || nextRow >= stop) {
      outside += row.length * (tile ? (range.right - left + 1) / width : 1)
      continue
    }
    bottom = nextRow++
    let placed = 0
    for (let columnIndex = left; columnIndex <= right; columnIndex++) {
      const offset = (columnIndex - left) % width
      const cell = row.at(offset)
      const kind = doc.columns.at(offset)
      const column = source.columns.at(columnIndex - 1)
      if (!cell || !kind || !column) continue
      const key = (index % height) * source.columns.length + columnIndex
      if (!converted.has(key))
        converted.set(key, convert(column, kind, cell, dates, resolvers))
      targets.push({
        rowIndex: bottom,
        columnIndex,
        conversion: converted.get(key),
      })
      placed++
    }
    if (!tile) outside += row.length - placed
  }
  if (!targets.length) return
  return {
    top,
    left,
    bottom,
    right,
    outside,
    resolvers,
    proposals(people: Matches): Proposal[] {
      return targets.map(({ rowIndex, columnIndex, conversion }) => ({
        rowIndex,
        columnIndex,
        value:
          typeof conversion === 'function' ? conversion(people) : conversion,
      }))
    },
  }
}
