import { Grid, clearSelection, type DisplayRow } from '@aster/grid'
import { useMessages } from '@aster/i18n/panoramas'
import type { BulkAction } from '@aster/ui'
import type { ViewSort } from '@aster/view-query'
import { useState } from 'react'
import { commands } from '../context'
import { columnsFor, projected, type Row } from './columns'
import { keyOf, placeFrom } from './pages'
import { controls } from './choices'
import { chosenRows, removalLimit } from './selection'
import type { ColumnSizes, TableProps } from './table-props'
import type { useRows } from './use-rows'
import type { useTypes } from './use-types'

function ignore() {
  return undefined
}

export function ResultsGrid({
  view,
  sizes,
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
  readonly result: ReturnType<typeof useRows>['result']
  readonly sizes: ColumnSizes
  readonly find: ReturnType<typeof useTypes>['find']
  readonly report: (start: number, end: number) => void
  readonly sort: ViewSort | undefined
  readonly group: string | undefined
  readonly onSort: (sort: ViewSort) => void
}) {
  const t = useMessages()
  const [selection, setSelection] = useState(clearSelection)
  const columns = columnsFor(t, {
    view,
    sort,
    group,
    onSort,
    onOpen,
    widths: sizes.widths,
  })
  const { rows, ids } = result
  const current = opened && keyOf(opened)
  const row = current === undefined ? -1 : ids.indexOf(current)
  const chosen = chosenRows(ids, selection)
  const removeSelected: BulkAction | undefined = onRemove && {
    id: commands.remove,
    label: t('panoGridRemoveItem'),
    icon: controls.remove,
    disabledReason:
      chosen.length > removalLimit
        ? t('panoRemoveLimit', { count: removalLimit })
        : undefined,
    onSelect: () => {
      const [only, ...more] = chosen
      onRemove(
        chosen.flatMap((id) => placeFrom(id) ?? []),
        only !== undefined && more.length === 0
          ? rows.get(ids.indexOf(only))?.record.title
          : undefined,
      )
    },
  }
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
      onColumnResize={sizes.resize}
      rowCount={ids.length}
      itemCount={ids.length}
      getRow={getRow}
      rowIds={(start, end) => Promise.resolve(ids.slice(start, end))}
      resultKey={result.key}
      layoutRevision={result.layoutRevision}
      onRangeChange={report}
      opened={
        current !== undefined && row >= 0
          ? { id: current, index: row }
          : undefined
      }
      focusRef={focusRef}
      selection={selection}
      onSelectionChange={setSelection}
      bulkBar={
        removeSelected && {
          label: t('panoGridSelection'),
          countText: t('panoGridChosen', { count: chosen.length }),
          clearLabel: t('gridClearSelection'),
          moreLabel: t('panoGridActions'),
          actions: [removeSelected],
        }
      }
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
