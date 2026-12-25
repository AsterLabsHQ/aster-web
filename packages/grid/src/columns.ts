import {
  columnPinningFeature,
  columnSizingFeature,
  rowSelectionFeature,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import { useMemo, useState } from 'react'
import type { Track } from './grid-row'
import type { DisplayRow, GridColumn } from './types'
import type { WindowItem } from './window'

const features = tableFeatures({
  columnSizingFeature,
  columnPinningFeature,
  rowSelectionFeature,
})
const reserve = 96

// The width that a person drags a column to.
type Preview = { id: string; width: number }
function columnLayout<Row>(
  columns: readonly GridColumn<Row>[],
  preview: Preview | undefined,
) {
  const titles = columns.filter((c) => c.rowHeader)
  const title = titles.at(0)
  if (!title || titles.length !== 1) throw Error('GRID_ROW_HEADER')
  const start = [
    title.id,
    ...columns
      .filter((c) => !c.rowHeader && c.pinned === 'start')
      .map((c) => c.id),
  ]
  const byId = new Map(columns.map((c) => [c.id, c]))
  const definitions = columns.map((c) => ({
    id: c.id,
    header: c.header,
    size: preview?.id === c.id ? preview.width : c.width,
    minSize: c.minWidth,
    maxSize: c.maxWidth,
  }))
  return { byId, definitions, columnPinning: { start, end: [] } }
}

export function need<T>(value: T | undefined): T {
  if (value === undefined) throw Error('GRID_COLUMN')
  return value
}

// The rows that are mounted now, with their places.
type Data<Row> = readonly {
  readonly position: WindowItem
  readonly display: DisplayRow<Row> | undefined
}[]

// Which columns there are and how wide. The pinned ones give way first when the page is narrow.
export function useColumns<Row>({
  columns,
  data,
  sampleWidth,
  viewportWidth,
}: {
  readonly columns: readonly GridColumn<Row>[]
  readonly data: Data<Row>
  readonly sampleWidth: number
  readonly viewportWidth: number
}) {
  const [preview, setPreview] = useState<Preview>()
  const layout = useMemo(
    () => columnLayout(columns, preview),
    [columns, preview],
  )
  const table = useTable(
    {
      features,
      columns: layout.definitions,
      data,
      state: { columnPinning: layout.columnPinning },
    },
    (state) => ({ columnPinning: state.columnPinning }),
  )
  const selectionWidth = Math.max(40, sampleWidth + 2)
  const frozen = table.getStartLeafColumns().map((c) => ({
    definition: need(layout.byId.get(c.id)),
    width: c.getSize(),
  }))
  const minimum = frozen.reduce(
    (sum, c) => sum + c.definition.minWidth,
    selectionWidth,
  )
  const room = frozen.length < columns.length ? reserve : 0
  const minWidth = minimum + room + 2
  const budget = Math.max(0, viewportWidth - minimum - room)
  const pinned = frozen.reduce<Track<Row>[]>((result, c) => {
    const offset = result.reduce((sum, t) => sum + t.width, selectionWidth)
    const used = result.reduce(
      (sum, t) => sum + t.width - t.definition.minWidth,
      0,
    )
    const width = Math.min(
      c.width,
      c.definition.minWidth + Math.max(0, budget - used),
    )
    return [...result, { definition: c.definition, width, offset }]
  }, [])
  const scrolling = table.getCenterLeafColumns().map((c) => ({
    definition: need(layout.byId.get(c.id)),
    width: c.getSize(),
    offset: undefined,
  }))
  const tracks = [...pinned, ...scrolling]
  const firstScrolling = pinned.length + 1
  const pinnedWidth = pinned.reduce((sum, c) => sum + c.width, selectionWidth)
  const scrollingWidth = scrolling.reduce((sum, c) => sum + c.width, 0)
  const width = pinnedWidth + scrollingWidth
  return {
    table,
    setPreview,
    selectionWidth,
    pinned,
    scrolling,
    tracks,
    firstScrolling,
    minWidth,
    pinnedWidth,
    scrollingWidth,
    width,
  }
}
