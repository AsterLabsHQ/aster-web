import type { GridProps } from './types'

export function assertEditLabels<Row>(
  props: Pick<GridProps<Row>, 'columns' | 'editLabels' | 'onCommit' | 'dates'>,
): void {
  if (props.onCommit === undefined) return
  for (const { edit } of props.columns) {
    if (edit?.kind === 'dateRange' && props.dates === undefined)
      throw new Error('GRID_DATES_CONFIG')
    if (
      (edit?.kind === 'options' && props.editLabels?.options === undefined) ||
      (edit?.kind === 'person' && props.editLabels?.person === undefined)
    )
      throw new Error('GRID_EDIT_LABELS')
  }
}
