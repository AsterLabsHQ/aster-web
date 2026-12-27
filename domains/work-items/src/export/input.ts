import type { ExportInput } from './api'
import type { ListCommandContext } from '../records/command-context'

export const maxColumns = 84
export function invalidSelection(ids: readonly string[] | undefined) {
  return ids !== undefined && (ids.length === 0 || ids.length > 5000)
}
export function exportInput(
  { recordIds, query }: Pick<ListCommandContext, 'recordIds' | 'query'>,
  columns: readonly string[],
  format: ExportInput['format'],
  importable: boolean,
): ExportInput | 'exportSelectionLimit' | 'exportColumnLimit' {
  if (invalidSelection(recordIds)) return 'exportSelectionLimit'
  const ids = [...columns]
  if (importable && !ids.includes('__code') && !ids.includes('__id'))
    ids.push('__code')
  if (!columns.length || ids.length > maxColumns) return 'exportColumnLimit'
  return {
    format,
    importable,
    columns: ids,
    ...(recordIds ? { recordIds } : { query }),
  }
}
