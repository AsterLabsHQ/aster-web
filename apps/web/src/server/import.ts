import { newKey } from '@aster/platform/browser'
import { saveFile } from '@aster/platform/save-file'
import { HttpError } from '@aster/transport'
import { connectImport } from '@aster/transport/import'
import type { ImportApi } from '@aster/work-items'
import { settle, type Server } from './guard'

function refusal(error: unknown) {
  if (!(error instanceof HttpError)) return 'connection'
  if (error.status >= 500 || error.status === 429) return 'connection'
  switch (error.status) {
    case 403:
      return 'forbidden'
    case 404:
      return 'gone'
    case 410:
      return 'expired'
    case 413:
      return 'too_large'
    case 415:
      return 'wrong_kind'
    default:
      return error.code
  }
}

export function openImport(
  { token, guard }: Server,
  watch: ImportApi['watch'],
): ImportApi {
  const api = connectImport(token)
  const settled = settle(guard, refusal)
  const mapping = settle(guard, (error) =>
    error instanceof HttpError && error.status === 409
      ? 'stale_revision'
      : refusal(error),
  )
  return {
    watch,
    newKey,
    template: async (projectId, typeId, format) => {
      const result = await settled(
        api.downloadRecordImportTemplate(projectId, { typeId, format }),
      )
      if (typeof result === 'string') return result
      saveFile(result, 'template.' + format)
      return undefined
    },
    create: (projectId, typeId, mode, file, format) =>
      settled(
        api.createRecordImport(projectId, { typeId, mode, file, format }),
      ),
    mapping: (projectId, id, expectedMappingRevision, columns) =>
      mapping(
        api.updateRecordImportMapping(projectId, id, {
          expectedMappingRevision,
          columns,
        }),
      ),
    preview: (projectId, id) => settled(api.previewRecordImport(projectId, id)),
    apply: (projectId, id, previewHash, key) =>
      settled(api.applyRecordImport(projectId, id, { previewHash }, key)),
    read: (projectId, id, signal) =>
      settled(api.getRecordImport(projectId, id, signal)),
    cancel: (projectId, id) => settled(api.cancelRecordImport(projectId, id)),
    errors: async (projectId, id, format) => {
      const result = await settled(
        api.downloadRecordImportErrors(projectId, id),
      )
      if (typeof result === 'string') return result
      saveFile(result, 'errors.' + format)
      return undefined
    },
  }
}
