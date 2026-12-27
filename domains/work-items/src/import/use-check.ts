import { useSendKey } from '@aster/platform'
import { useState } from 'react'
import type { ImportApi, ImportPreview, ImportSession } from './api'
import { applyInput } from './model'

export function useCheck(api: ImportApi) {
  const [preview, setPreview] = useState<ImportPreview>()
  const { keyFor } = useSendKey(api.newKey)
  async function read(session: ImportSession) {
    setPreview(undefined)
    const result = await api.preview(session.projectId, session.id)
    if (typeof result === 'string') return result
    if (
      result.importId !== session.id ||
      result.mappingRevision !== session.mappingRevision
    )
      return 'stale_revision'
    setPreview(result)
    return result
  }
  function apply(session: ImportSession) {
    const input = preview && applyInput(session, preview)
    if (!input) return
    return api.apply(
      session.projectId,
      input.id,
      input.previewHash,
      keyFor(input),
    )
  }
  return {
    read,
    preview,
    apply,
    clear: () => {
      setPreview(undefined)
    },
  }
}
