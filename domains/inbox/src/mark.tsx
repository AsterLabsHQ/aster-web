import { AgentAvatar, Avatar } from '@aster/ui'
import {
  Calendar,
  ChartColumn,
  CircleAlert,
  CircleCheck,
  Table,
  Zap,
  Bookmark,
  User,
} from '@aster/ui/icons'
import type { Notification } from './api'

// Who or what a message comes from. The text beside it names both.
export function NoticeMark({ one }: { one: Notification }) {
  const { kind, triggerActor } = one
  if (triggerActor?.kind === 'member' && triggerActor.id !== undefined)
    return (
      <Avatar
        memberId={triggerActor.id}
        name={triggerActor.name ?? ''}
        size="md"
        decorative
      />
    )
  switch (kind) {
    case 'agent_question':
    case 'agent_completed':
    case 'agent_failed':
      return <AgentAvatar name="" size="md" decorative />
    case 'space_access_review':
    case 'space_access_result':
      return <User />
    case 'automation_work_item':
      return <Zap />
    case 'followed_work_item':
    case 'comment_mention':
    case 'work_item_assigned':
    case 'work_item_node_assigned':
      return <Bookmark />
    case 'work_item_due':
      return <Calendar />
    case 'metric_digest':
      return <ChartColumn />
    case 'review_issue':
      return <CircleAlert />
    case 'record_import_completed':
      return <Table />
    case 'node_consent_revoked':
      return <CircleCheck />
  }
}
