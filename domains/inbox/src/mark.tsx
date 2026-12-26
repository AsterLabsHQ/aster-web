import { AgentAvatar, Avatar } from '@aster/ui'
import type { Notification } from './api'
import type { NoticeIcon } from './texts'

// Who or what a message comes from. The text beside it names both.
export function NoticeMark({
  one: { triggerActor },
  icon: Icon,
}: {
  one: Notification
  icon: NoticeIcon
}) {
  if (triggerActor?.kind === 'member' && triggerActor.id !== undefined)
    return (
      <Avatar
        memberId={triggerActor.id}
        name={triggerActor.name ?? ''}
        size="md"
        decorative
      />
    )
  return Icon === 'agent' ? (
    <AgentAvatar name="" size="md" decorative />
  ) : (
    <Icon />
  )
}
