import { download } from '@aster/platform/browser'
import { HttpError } from '@aster/transport'
import { connectExport } from '@aster/transport/export'
import type { ExportApi } from '@aster/work-items'
import { settle, type Server } from './guard'
import { recordSet } from './record-list'

function refusal(error: unknown) {
  if (!(error instanceof HttpError)) return 'connection'
  if (error.status === 403) return 'forbidden'
  if (error.status === 404 || error.status === 410) return 'gone'
  return error.code
}

export function openExport(
  { token, guard }: Server,
  watch: ExportApi['watch'],
): ExportApi {
  const api = connectExport(token)
  const settled = settle(guard, refusal)
  return {
    watch,
    create: (projectId, input) => {
      const { columns, format, importable } = input
      const target =
        'query' in input
          ? { query: recordSet(input.query) }
          : { recordIds: input.recordIds }
      return settled(
        api.createRecordExport(projectId, {
          ...target,
          columns,
          format,
          importable,
        }),
      )
    },
    list: (projectId, signal) =>
      settled(api.listRecordExports(projectId, signal)),
    read: (projectId, id, signal) =>
      settled(api.getRecordExport(projectId, id, signal)),
    cancel: (projectId, id) => settled(api.cancelRecordExport(projectId, id)),
    download: async (projectId, id) => {
      const result = await settled(api.downloadRecordExport(projectId, id))
      if (typeof result === 'string') return result
      download(result.download.url)
      return undefined
    },
  }
}
