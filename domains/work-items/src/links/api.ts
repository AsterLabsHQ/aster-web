import type { CancellationSignal } from '@aster/platform'
import type { RecordPlace } from '../record/api'

// How items of one type belong to those of another, or of the same.
export type Relation = {
  readonly id: string
  // As the source sees the target, and the other way round.
  readonly name: string
  readonly reverseName: string
  readonly sourceTypeId: string
  readonly targetTypeId: string
}

export type Link = {
  readonly relationId: string
  readonly sourceId: string
  readonly targetId: string
}
export type LinkedItem = Link & {
  // `outbound`: the item on the page is the source.
  readonly direction: 'outbound' | 'inbound'
  readonly record: {
    readonly id: string
    readonly typeId: string
    readonly title: string
  }
}
type LinkPage = {
  readonly items: readonly LinkedItem[]
  readonly nextCursor?: string
}

export type LinkRefusal =
  | 'forbidden'
  | 'adminOnly'
  | 'gone'
  | 'limit'
  | 'hasParent'
  | 'cycle'
  | 'tooDeep'
  | 'archived'
  | 'category'
  | 'failed'

export type FoundItem = { readonly id: string; readonly title: string }
export type FoundItems = {
  readonly items: readonly FoundItem[]
  // The server knows more of them.
  readonly partial: boolean
}

export type LinksApi = {
  readonly list: (
    place: RecordPlace,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<LinkPage>
  // A text says why it did not work. Adding what is there already changes nothing.
  readonly add: (
    projectId: string,
    link: Link,
  ) => Promise<LinkRefusal | undefined>
  readonly remove: (
    projectId: string,
    link: Link,
  ) => Promise<LinkRefusal | undefined>
  // Items of one type by their title.
  readonly find: (
    projectId: string,
    typeId: string,
    query: string,
    signal: CancellationSignal,
  ) => Promise<FoundItems>
}
