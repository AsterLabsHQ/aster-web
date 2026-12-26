import { Grid } from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import { useDateLabels } from '../dates'
import { useReorderLabels } from '../reorder-labels'
import type { WorkItem } from '../types'
import type { ViewProps } from '../view-props'
import { useColumns } from './columns'
import { useEditing } from './editing'
import { useGridProps } from './grid-props'
import { useCount } from './use-count'

export default function TableView({ context }: ViewProps) {
  const { rows, opened, focusRef, locale, today, calendar } = context
  const t = useMessages()
  const labels = useReorderLabels()
  const sorted = rows.sorted ?? context.query.sort.length > 0
  const order = { labels, name: (item: WorkItem) => item.title }
  const columns = useColumns(context)
  const shared = useGridProps(context)
  const editing = useEditing(context)
  const dates = useDateLabels(locale)
  const index = opened === undefined ? undefined : rows.locate(opened)
  return (
    <Grid
      fill
      label={shared.label}
      columns={columns.table}
      onColumnResize={columns.resize}
      rowCount={rows.rowCount}
      itemCount={shared.itemCount}
      getRow={shared.getRow}
      rowIds={shared.rowIds}
      ordering={
        rows.onRank
          ? sorted
            ? { ...order, sorted: t('itemsSortedOrder') }
            : { ...order, onMove: rows.onRank }
          : undefined
      }
      resultKey={rows.key}
      layoutRevision={rows.revision}
      onRangeChange={rows.onRangeChange}
      opened={
        opened === undefined || index === undefined
          ? undefined
          : { id: opened, index }
      }
      focusRef={focusRef}
      selection={shared.selection}
      onSelectionChange={shared.onSelectionChange}
      bulkBar={shared.bulkBar}
      onGroupToggle={shared.onGroupToggle}
      onExpandToggle={shared.onExpandToggle}
      rowNumbers
      formatRowNumber={shared.formatRowNumber}
      formatCount={useCount()}
      selectAllLabel={shared.selectAllLabel}
      selectRowLabel={shared.selectRowLabel}
      resizeLabel={shared.resizeLabel}
      resizeMenu={shared.resizeMenu}
      narrowLabel={shared.narrowLabel}
      widenLabel={shared.widenLabel}
      emptyText={shared.emptyText}
      rangeLabels={shared.rangeLabels}
      dates={{ ...dates, today, calendar }}
      canEdit={editing.canEdit}
      onCommit={editing.onCommit}
      onSkip={editing.onSkip}
      onUndo={editing.onUndo}
      onRedo={editing.onRedo}
      cellStatus={editing.cellStatus}
      pasteLabels={editing.pasteLabels}
      pendingLabel={editing.pendingLabel}
      conflictHintText={editing.conflictHintText}
      editDiscardedText={editing.editDiscardedText}
      formatCommitError={editing.formatCommitError}
      editLabels={editing.editLabels}
    />
  )
}
