import { Grid } from '@aster/grid'
import { useDateLabels } from '../dates'
import type { ViewProps } from '../view-props'
import { useColumns } from './columns'
import { useEditing } from './editing'
import { useGridProps } from './grid-props'
import { useCount } from './use-count'

export default function TableView({ context }: ViewProps) {
  const { rows, opened, focusRef, locale, today, calendar } = context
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
