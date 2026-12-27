export type PreviewTarget =
  | { readonly eventId: string }
  | { readonly recordId: string; readonly nodeId?: string }
  | 'automation.recurring_scheduled'
  | 'automation.collection_scheduled'

export type CollectionTrial<Step> = {
  readonly nextScheduledFor?: string
  readonly filterDate?: string
  readonly truncated: boolean
  readonly actionIssue?: {
    readonly code:
      'work_item_type_disabled' | 'automation_notification_channel_unavailable'
  }
  readonly samples: readonly {
    readonly recordId: string
    readonly title: string
    readonly actionStatus?: 'would_apply' | 'skipped'
    readonly reasonCode?: 'automation_notification_no_recipients'
    readonly steps?: readonly Step[]
  }[]
}
