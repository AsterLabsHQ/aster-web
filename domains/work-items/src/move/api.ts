import type { CancellationSignal } from '@aster/platform'
import type {
  RecordPlace,
  RecordRefusal,
  RecordSnapshot,
  RecordType,
} from '../record/api'
import type { FieldMapping, FieldResult } from '../transfer/preview'

export type MoveRefusal =
  RecordRefusal | 'stalePreview' | 'conflict' | { readonly issue: string }
type MoveType = Pick<RecordType, 'id' | 'name'>
export type OptionMapping = {
  sourceFieldId: string
  sourceOptionId: string
  targetOptionId: string
}
export type MoveInput = {
  readonly targetProjectId: string
  readonly typeId?: string
  readonly includeComments: boolean
  readonly fieldMapping?: FieldMapping[]
  readonly optionMapping?: OptionMapping[]
}
type MoveCommit = MoveInput & {
  readonly revision: string
  readonly previewHash: string
}
export type DroppedOption = {
  readonly sourceFieldId: string
  readonly targetFieldId: string
  readonly sourceOptionId: string
  readonly label?: string
}
export type MovePreview = {
  readonly canMove: boolean
  readonly previewHash?: string
  readonly targetType?: MoveType & { readonly key: string }
  readonly mappedFields: readonly FieldResult[]
  readonly droppedFieldIds: readonly string[]
  readonly droppedOptions: readonly DroppedOption[]
  readonly missingFieldIds: readonly string[]
  readonly droppedMemberIds: readonly string[]
  readonly staysBehind: {
    readonly relationCount: number
    readonly workTimeEntryCount: number
    readonly hasPlan: boolean
    readonly fileCount: number
    readonly omittedCommentCount: number
  }
  readonly blockers: readonly { readonly code: string }[]
}

export type MoveApi = {
  readonly previewMove: (
    place: RecordPlace,
    input: MoveInput,
    signal: CancellationSignal,
  ) => Promise<MovePreview | MoveRefusal>
  readonly move: (
    place: RecordPlace,
    key: string,
    input: MoveCommit,
  ) => Promise<RecordSnapshot | MoveRefusal>
  readonly moveTypes: (
    projectId: string,
    signal: CancellationSignal,
  ) => Promise<readonly MoveType[] | MoveRefusal>
}
