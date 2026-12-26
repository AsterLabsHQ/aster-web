import type { CancellationSignal } from '@aster/platform'

type Content = {
  readonly title: string
  readonly paragraphs?: readonly string[]
  readonly fields?: readonly {
    readonly label: string
    readonly value: string
  }[]
  readonly link?: { readonly archived?: true; readonly recycleBin?: true }
  readonly workItem?: { readonly title: string; readonly displayCode?: string }
  readonly statusChange?: {
    readonly previousStatus: string
    readonly previousStatusName?: string
    readonly status: string
    readonly statusName?: string
  }
  readonly importResult?: {
    readonly fileName?: string
    readonly totalRows: number
    readonly createdRows: number
    readonly failedRows: number
    readonly skippedRows: number
  }
  readonly node?: { readonly nodeName?: string }
  readonly due?: { readonly phase: string; readonly dueDate: string }
}
type Subject =
  | {
      readonly kind: 'space_access_review' | 'space_access_result'
      readonly spaceId: string
      // The decision about the request for access.
      readonly status: string
    }
  | {
      readonly kind: 'project_access_review' | 'project_access_result'
      readonly projectId: string
      readonly status: string
    }
  | { readonly kind: 'node_consent_revoked' }
  | {
      readonly kind: 'followed_work_item'
      readonly eventType: string
      readonly content: Content
    }
  | {
      readonly kind: 'record_import_completed'
      readonly status: string
      readonly content: Content
    }
  | {
      readonly kind:
        | 'agent_question'
        | 'agent_completed'
        | 'agent_failed'
        | 'automation_work_item'
        | 'comment_mention'
        | 'comment_reply'
        | 'metric_digest'
        | 'review_issue'
        | 'work_item_assigned'
        | 'work_item_node_assigned'
        | 'work_item_due'
      readonly content: Content
    }

// A message to the member who is signed in.
export type Notification = Subject & {
  readonly id: string
  readonly projectId?: string
  readonly recordId?: string
  readonly triggerActor?: {
    readonly kind: string
    readonly id?: string
    readonly name?: string
  }
  readonly latestAt: string
  // Events of the same item that follow each other closely count as one message.
  readonly mergeCount: number
  readonly readAt?: string
}

// The version of a message that a person saw. A newer one stays unread.
export type Seen = Pick<Notification, 'id' | 'mergeCount'>

export type NotificationPage = {
  readonly items: readonly Notification[]
  readonly nextCursor?: string
  // Of the whole inbox, not only of this page.
  readonly unreadCount: number
}

export type InboxApi = {
  readonly list: (
    question: { readonly cursor?: string; readonly unreadOnly: boolean },
    signal: CancellationSignal,
  ) => Promise<NotificationPage>
  readonly countUnread: (signal: CancellationSignal) => Promise<number>
  // `newer`: something happened since, so the message stays unread.
  readonly read: (seen: Seen) => Promise<'read' | 'newer' | 'failed'>
  // A page of the unread messages, to mark them. `undefined`: it could not be read.
  readonly listUnread: (
    cursor: string | undefined,
  ) => Promise<NotificationPage | undefined>
  // `false`: the server did not take it.
  readonly readMany: (seen: readonly Seen[]) => Promise<boolean>
}
// What the way to the inbox needs.
export type UnreadApi = Pick<InboxApi, 'countUnread'>
