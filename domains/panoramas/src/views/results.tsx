import {
  Grid,
  clearSelection,
  useObservedRef,
  useRect,
  type DisplayRow,
} from '@aster/grid'
import { useMessages } from '@aster/i18n/panoramas'
import type { ViewSort } from '@aster/view-query'
import { useCallback, useState } from 'react'
import { columnsFor, projected, type Row } from './columns'
import { keyOf, type windowOf } from './pages'
import type { TableProps } from './table'
import type { useTypes } from './use-types'

function ignore() {
  return undefined
}

function useColumnSize(focusRef: TableProps['focusRef']) {
  const { node, attach } = useObservedRef()
  const focus = useCallback(
    (element: typeof node) => {
      attach(element)
      focusRef(element)
    },
    [attach, focusRef],
  )
  const { width, height } = useRect(node)
  // Ordinary columns share the available space. The title starts twice as wide.
  const unit = width > 0 && height > 0 ? Math.round((width + height) / 12) : 0
  return { focus, unit }
}

export function ResultsGrid({
  view,
  focusRef,
  opened,
  onOpen,
  onRemove,
  report,
  find,
  result,
  sort,
  group,
  onSort,
}: Pick<TableProps, 'view' | 'focusRef' | 'opened' | 'onOpen' | 'onRemove'> & {
  readonly result: ReturnType<typeof windowOf>
  readonly find: ReturnType<typeof useTypes>['find']
  readonly report: (start: number, end: number) => void
  readonly sort: ViewSort | undefined
  readonly group: string | undefined
  readonly onSort: (sort: ViewSort) => void
}) {
  const t = useMessages()
  const [selection, setSelection] = useState(clearSelection)
  const [widths, setWidths] = useState<ReadonlyMap<string, number>>(new Map())
  const { focus, unit } = useColumnSize(focusRef)
  const columns = columnsFor(t, {
    view,
    sort,
    group,
    onSort,
    onOpen,
    onRemove,
    widths,
    unit,
  })
  const { rows, ids, revision } = result
  const current = opened && keyOf(opened)
  const row = current === undefined ? -1 : ids.indexOf(current)
  function getRow(index: number): DisplayRow<Row> | undefined {
    const item = rows.get(index)
    const id = ids.at(index)
    if (!item || id === undefined) return
    return {
      kind: 'item',
      id,
      row: projected(item, find(item)),
      expanded: false,
      depth: 0,
      expandable: false,
    }
  }
  return (
    <Grid
      fill
      rowNumbers
      label={view.name}
      columns={columns}
      onColumnResize={(id, size) => {
        setWidths((previous) => new Map(previous).set(id, size))
      }}
      rowCount={ids.length}
      itemCount={ids.length}
      getRow={getRow}
      rowIds={(start, end) => Promise.resolve(ids.slice(start, end))}
      resultKey={revision}
      layoutRevision={ids.length}
      onRangeChange={report}
      opened={
        current !== undefined && row >= 0
          ? { id: current, index: row }
          : undefined
      }
      focusRef={focus}
      selection={selection}
      onSelectionChange={setSelection}
      onGroupToggle={ignore}
      onExpandToggle={ignore}
      formatRowNumber={(count) => t('badgeCount', { count })}
      formatCount={(count, capped) =>
        t(capped ? 'badgeOverflow' : 'badgeCount', { count })
      }
      selectAllLabel={t('panoGridSelectAll')}
      selectRowLabel={({ item }) =>
        t('panoGridSelect', { name: item.record.title })
      }
      resizeLabel={(name) => t('panoGridResize', { name })}
      resizeMenu={(name) => t('panoGridMenu', { name })}
      narrowLabel={t('panoGridNarrow')}
      widenLabel={t('panoGridWiden')}
      emptyText={t('historyEmpty')}
      rangeLabels={{
        selected: (count, n) =>
          t('panoGridSelected', { rows: count, columns: n }),
        copied: (count) => t('panoGridCopy', { count }),
      }}
    />
  )
}
