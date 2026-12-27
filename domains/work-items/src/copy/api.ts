import type { RecordPlace, RecordRefusal, RecordSnapshot } from '../record/api'

export type CopyRefusal = RecordRefusal | 'limit' | 'conflict'
export type CopyApi = {
  readonly duplicate: (
    place: RecordPlace,
    key: string,
    input: { title: string; includeSubtasks: boolean },
  ) => Promise<
    | {
        readonly item: RecordSnapshot
        readonly droppedFieldIds: readonly string[]
      }
    | CopyRefusal
  >
}
