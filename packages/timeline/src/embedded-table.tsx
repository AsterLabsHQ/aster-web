import { Grid, type GridEmbeddedConfig } from '@aster/grid'
import type { TimelineGridConfig, TimelineItemProps } from './types'

// The table that shares its rows with the chart.
export function EmbeddedTable<Row>({
  grid,
  chart: {
    rowCount,
    resultKey,
    layoutRevision,
    formatCount,
    opened,
    today,
    calendar,
  },
  getRow,
  embedded,
}: {
  grid: TimelineGridConfig<Row>
  chart: Pick<
    TimelineItemProps<Row>,
    | 'rowCount'
    | 'resultKey'
    | 'layoutRevision'
    | 'formatCount'
    | 'opened'
    | 'today'
    | 'calendar'
  >
  getRow: TimelineGridConfig<Row>['getRow']
  embedded: GridEmbeddedConfig
}) {
  const shared = {
    label: grid.label,
    rowCount,
    resultKey,
    layoutRevision,
    getRow,
    selection: grid.selection,
    onSelectionChange: grid.onSelectionChange,
    selectRowLabel: grid.selectRowLabel,
    onGroupToggle: grid.onGroupToggle,
    onExpandToggle: grid.onExpandToggle,
    onColumnResize: grid.onColumnResize,
    resizeLabel: grid.resizeLabel,
    emptyText: grid.emptyText,
    rowNumbers: grid.rowNumbers,
    tree: grid.tree,
    formatRowNumber: grid.formatRowNumber,
    formatCount,
    selectAllLabel: grid.selectAllLabel,
    itemCount: grid.itemCount,
    rowIds: grid.rowIds,
    rangeLabels: grid.rangeLabels,
    resizeMenu: grid.resizeMenu,
    narrowLabel: grid.narrowLabel,
    widenLabel: grid.widenLabel,
    opened,
    embedded,
  }
  if (grid.onCommit === undefined)
    return <Grid {...shared} columns={grid.columns} />
  const editing = {
    canEdit: grid.canEdit,
    onCommit: grid.onCommit,
    onSkip: grid.onSkip,
    onUndo: grid.onUndo,
    onRedo: grid.onRedo,
    pasteLabels: grid.pasteLabels,
    cellStatus: grid.cellStatus,
    pendingLabel: grid.pendingLabel,
    formatCommitError: grid.formatCommitError,
    editDiscardedText: grid.editDiscardedText,
    conflictHintText: grid.conflictHintText,
    editLabels: grid.editLabels,
  }
  if (grid.dates === undefined)
    return <Grid {...shared} {...editing} columns={grid.columns} />
  const { dates } = grid
  function scheduleConfig() {
    return { ...dates, today, calendar }
  }
  return (
    <Grid
      {...shared}
      {...editing}
      columns={grid.columns}
      dates={scheduleConfig()}
    />
  )
}
