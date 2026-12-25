import { useMessages } from '@aster/i18n/work-items'
import type { WorkItem } from '../types'
import type { ViewContext } from '../view-props'
import { useSelection } from './selection'

function ignore() {
  return undefined
}

export function useCount() {
  const t = useMessages()
  return (count: number, capped: boolean) =>
    capped ? t('badgeOverflow', { count }) : t('badgeCount', { count })
}

// What the table and the table beside the Gantt chart share.
export function useGridProps({ rows, schema, onBulkChange }: ViewContext) {
  const t = useMessages()
  const selected = useSelection(rows.key, rows.itemCount, {
    schema,
    onBulkChange,
  })
  return {
    ...selected,
    label: t('gridItemsTitle'),
    itemCount: rows.itemCount,
    getRow: rows.row,
    rowIds: rows.ids,
    onGroupToggle: rows.onGroupToggle,
    onExpandToggle: ignore,
    rowNumbers: true,
    formatRowNumber: (value: number) =>
      t('metricNumber', { value: rows.position(value - 1) }),
    selectAllLabel: t('gridSelectAll'),
    selectRowLabel: ({ title }: WorkItem) => t('gridSelectRow', { title }),
    resizeLabel: (header: string) => t('gridResize', { header }),
    resizeMenu: (header: string) => t('gridColumnMenu', { header }),
    narrowLabel: t('gridNarrow'),
    widenLabel: t('gridWiden'),
    emptyText: t(rows.rowCount === 0 ? 'itemsNone' : 'gridBlank'),
    rangeLabels: {
      selected: (rowCount: number, columns: number) =>
        t('gridRangeSelected', { rows: rowCount, columns }),
      copied: (count: number) => t('gridCopied', { count }),
    },
  }
}
