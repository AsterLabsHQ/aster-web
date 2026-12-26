import {
  NewItemDialog as NewItemForm,
  type NewItemProps,
} from '@aster/work-items'
import { useState } from 'react'
import type { Server } from './server/guard'
import { openRecords } from './server/records'

export function NewItemDialog({
  server,
  projectId,
  types,
  me,
  open,
  day,
  calendarFields,
  returnFocus,
  onClose,
  onCreated,
}: Omit<NewItemProps, 'api'> & { readonly server: Server }) {
  const [records] = useState(() => openRecords(server))
  return (
    <NewItemForm
      api={records}
      projectId={projectId}
      types={types}
      me={me}
      open={open}
      day={day}
      calendarFields={calendarFields}
      returnFocus={returnFocus}
      onClose={onClose}
      onCreated={onCreated}
    />
  )
}
