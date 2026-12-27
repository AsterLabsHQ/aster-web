import type { ReactNode } from 'react'
import type { BatchInput } from '../api'
import type { ActiveList, Session } from '../context'

export type WorkflowProps = ActiveList &
  Pick<
    Session,
    'projectId' | 'configRevision' | 'open' | 'onClose' | 'title'
  > & {
    readonly mode: 'done' | 'status' | 'node'
    readonly disabled: boolean
    readonly onReview: (
      input: BatchInput,
      details?: ReadonlyMap<string, string>,
    ) => void
    readonly review: ReactNode
    readonly error?: string | undefined
    readonly reload: () => void
  }
