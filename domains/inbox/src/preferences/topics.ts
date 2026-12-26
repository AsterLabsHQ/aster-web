import type { Message } from '@aster/i18n/inbox-preferences'
import type { Notification } from '../api'

type Topic = readonly [
  kind: Notification['kind'],
  label: Message,
  detail: Message,
]
type Group = {
  readonly title: Message
  readonly locked: boolean
  readonly topics: readonly Topic[]
}

export const groups: readonly Group[] = [
  {
    title: 'preferenceWork',
    locked: false,
    topics: [
      ['work_item_assigned', 'preferenceAssigned', 'preferenceAssignedDetail'],
      ['work_item_node_assigned', 'preferenceStep', 'preferenceStepDetail'],
      ['work_item_due', 'preferenceDue', 'preferenceDueDetail'],
      [
        'followed_work_item',
        'preferenceFollowing',
        'preferenceFollowingDetail',
      ],
      ['review_issue', 'preferenceReview', 'preferenceReviewDetail'],
      ['node_consent_revoked', 'preferenceConsent', 'preferenceConsentDetail'],
    ],
  },
  {
    title: 'preferenceActivity',
    locked: false,
    topics: [
      ['space_access_result', 'preferenceAccess', 'preferenceAccessDetail'],
      [
        'project_access_result',
        'preferenceProjectAccess',
        'preferenceProjectAccessDetail',
      ],
      ['record_import_completed', 'preferenceImport', 'preferenceImportDetail'],
      ['automation_work_item', 'preferenceRules', 'preferenceRulesDetail'],
      ['metric_digest', 'preferenceMetrics', 'preferenceMetricsDetail'],
      ['agent_completed', 'preferenceAgentDone', 'preferenceAgentDoneDetail'],
      ['agent_failed', 'preferenceAgentFailed', 'preferenceAgentFailedDetail'],
    ],
  },
  {
    title: 'preferenceRequired',
    locked: true,
    topics: [
      ['comment_mention', 'preferenceMentions', 'preferenceMentionsDetail'],
      ['comment_reply', 'preferenceReplies', 'preferenceRepliesDetail'],
      ['space_access_review', 'preferenceRequests', 'preferenceRequestsDetail'],
      [
        'project_access_review',
        'preferenceProjectRequests',
        'preferenceProjectRequestsDetail',
      ],
      ['agent_question', 'preferenceQuestions', 'preferenceQuestionsDetail'],
    ],
  },
]

export const delivery = [
  ['off', 'preferenceOff', 'preferenceOffDetail'],
  ['instant', 'preferenceInstant', 'preferenceInstantDetail'],
  ['daily', 'preferenceDaily', 'preferenceDailyDetail'],
] as const

// Only the options in this picker belong to the edit. Others may be newer kinds
// or projects the member can no longer see.
export function mergeSelection(
  stored: readonly string[],
  options: readonly { readonly id: string }[],
  chosen: readonly { readonly id: string }[],
) {
  const known = new Set(options.map(({ id }) => id))
  const selected = new Set(chosen.map(({ id }) => id))
  const keep = stored.filter((id) => !known.has(id) || selected.has(id))
  return [...keep, ...[...selected].filter((id) => !stored.includes(id))]
}

export function toggleKind(
  muted: readonly string[],
  kind: string,
  enabled: boolean,
) {
  return enabled ? muted.filter((id) => id !== kind) : [...muted, kind]
}
