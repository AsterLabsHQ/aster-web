import {
  NewItemDialog as NewItemForm,
  type NewItemProps,
} from '@aster/work-items'
import { useState } from 'react'
import { openFiles } from './server/files'
import type { Server } from './server/guard'
import { openEdits } from './server/records'

export function NewItemDialog({
  server,
  projectId,
  types,
  me,
  open,
  day,
  preset,
  calendarFields,
  returnFocus,
  onClose,
  onCreated,
}: Omit<NewItemProps, 'api'> & { readonly server: Server }) {
  const [records] = useState(() => ({
    ...openEdits(server),
    files: openFiles(server),
  }))
  return (
    <NewItemForm
      api={records}
      projectId={projectId}
      types={types}
      me={me}
      open={open}
      day={day}
      preset={preset}
      calendarFields={calendarFields}
      returnFocus={returnFocus}
      onClose={onClose}
      onCreated={onCreated}
    />
  )
}
