import type { CancellationSignal } from '@aster/platform'
import type {
  RecordChange,
  RecordPlace,
  RecordRefusal,
  RecordSnapshot,
} from '../record/api'

export type TypeRefusal =
  RecordRefusal | 'stalePreview' | { readonly issue: string }

type TargetValue = NonNullable<NonNullable<RecordChange['values']>[string]>
export type FieldMapping = { sourceFieldId: string; targetFieldId: string }
export type TypeInput = {
  readonly targetTypeId: string
  readonly expectedRevision: string
  readonly targetWorkflowId?: string
  readonly targetStatusId?: string
  readonly fieldMappings?: FieldMapping[]
  readonly values?: Record<string, TargetValue>
}
type Named = { readonly id: string; readonly name: string }
export type TypePreview = {
  readonly action: 'change' | 'blocked'
  readonly previewHash?: string
  readonly targetWorkflowId: string
  readonly targetStatusId: string
  readonly availableWorkflows: readonly Named[]
  readonly availableStatuses: readonly Named[]
  readonly fields: readonly {
    readonly sourceFieldId: string
    readonly targetFieldId: string | null
  }[]
  readonly missingFieldIds: readonly string[]
  readonly droppedLinks: readonly {
    readonly relationId: string
    readonly count: number
  }[]
  readonly issues: readonly { readonly code: string }[]
}
export type ChangeTypeApi = {
  readonly previewType: (
    place: RecordPlace,
    input: TypeInput,
    signal: CancellationSignal,
  ) => Promise<TypePreview | TypeRefusal>
  readonly changeType: (
    place: RecordPlace,
    input: TypeInput & { readonly previewHash: string },
  ) => Promise<RecordSnapshot | TypeRefusal>
}
