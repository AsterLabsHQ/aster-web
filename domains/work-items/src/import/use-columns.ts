import { useAnswer } from '@aster/platform'
import type { ListCommandContext } from '../records/command-context'
import { useState } from 'react'
import type { ImportApi, ImportSession } from './api'
import { mapping } from './model'

export function useCreationFields(
  api: ListCommandContext['api'],
  projectId: string,
  typeId: string,
) {
  return useAnswer({
    kind: 'preview',
    name: ['import-fields', projectId, typeId],
    staleTime: 0,
    read: (signal) => api.readCreateForm(projectId, typeId, signal),
    select: (form) => form.fields.filter((field) => !field.readOnly),
  })
}

export function useColumns(api: ImportApi) {
  const [dirty, setDirty] = useState(false)
  const [row, setRow] = useState<number>()
  async function change(session: ImportSession, index: number, target: string) {
    setRow(index)
    setDirty(true)
    return api.mapping(
      session.projectId,
      session.id,
      session.mappingRevision,
      mapping(session.columns, index, target),
    )
  }
  function reset() {
    setDirty(false)
    setRow(undefined)
  }
  return { change, dirty, row, reset }
}
