import type { Message } from '@aster/i18n/record-files'
import type { ExportJob } from './api'

export const formats: readonly {
  value: ExportJob['format']
  label: Message
}[] = [
  { value: 'xlsx', label: 'exportExcel' },
  { value: 'csv', label: 'exportCsv' },
]

const states: Readonly<Record<ExportJob['status'], Message>> = {
  queued: 'exportQueued',
  running: 'exportRunning',
  ready: 'exportReady',
  failed: 'exportFailed',
  canceled: 'exportCanceled',
}

export function exportState(status: ExportJob['status']) {
  return states[status]
}

const refusals = new Map<string, Message>([
  ['record_export_busy', 'exportBusy'],
  ['record_export_limit', 'exportLimit'],
  ['record_export_outdated', 'exportOutdated'],
  ['record_export_not_ready', 'exportNotReady'],
  ['file_storage_unavailable', 'exportUnavailable'],
  ['forbidden', 'exportForbidden'],
  ['gone', 'exportGone'],
  ['connection', 'exportConnection'],
])

export function exportMessage(code: string | undefined): Message {
  return (code && refusals.get(code)) || 'exportUnknown'
}
