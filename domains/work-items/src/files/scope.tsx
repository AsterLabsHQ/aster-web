import { createContext, use, type ReactNode } from 'react'
import type { FilesApi } from './api'
import type { FileDesk } from './use-desk'

export type Scope = {
  readonly api: FilesApi
  readonly desk: FileDesk
  readonly projectId: string
  // A new item has none yet.
  readonly recordId?: string | undefined
}
const FilesContext = createContext<Scope | undefined>(undefined)

// The fields inside of it can hold files of this item.
export function FilesScope({
  scope,
  children,
}: {
  readonly scope: Scope
  readonly children: ReactNode
}) {
  return <FilesContext value={scope}>{children}</FilesContext>
}

// A form without files needs none.
export const useOptionalScope = () => use(FilesContext)
export function useFilesScope() {
  const scope = useOptionalScope()
  if (!scope) throw new Error('FILES_SCOPE')
  return scope
}
