import { useState } from 'react'
import type { LocalFile } from '@aster/platform'
import type { ListCommandContext } from '../records/command-context'
import type { ImportFormat, ImportMode } from './api'
import { fileKind } from './model'

export function useFile(context: ListCommandContext) {
  const {
    projectId,
    query: { typeId },
    api: { imports: api },
  } = context
  const [mode, setMode] = useState<ImportMode>(
    context.canCreate ? 'create' : 'update',
  )
  const [file, setFile] = useState<LocalFile>()
  const [format, setFormat] = useState<ImportFormat>('xlsx')
  const [error, setError] = useState<string>()
  function choose(files: readonly LocalFile[]) {
    const chosen = files[0]
    if (!chosen) return
    const kind = fileKind(chosen)
    if (files.length !== 1 || (kind !== 'xlsx' && kind !== 'csv')) {
      setError(files.length !== 1 ? 'multiple' : kind)
      setFile(undefined)
      return
    }
    setError(undefined)
    setFile(chosen)
  }
  const allowed = mode === 'create' ? context.canCreate : context.canUpdate
  return {
    mode,
    setMode,
    file,
    format,
    setFormat,
    choose,
    error,
    template: () => api.template(projectId, typeId, format),
    upload: () => {
      if (!file || !allowed) return
      const kind = fileKind(file)
      if (kind === 'xlsx' || kind === 'csv')
        return api.create(projectId, typeId, mode, file, kind)
      return
    },
    blocked: !file || !allowed,
  }
}
