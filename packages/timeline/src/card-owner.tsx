import { AgentAvatar, Avatar, type TimelineItemCardPayload } from '@aster/ui'

export function renderCardOwnerAvatar(payload: TimelineItemCardPayload) {
  if (payload.ownerId === undefined) return null
  return payload.ownerAgent ? (
    <AgentAvatar name={payload.ownerName} size="xs" decorative />
  ) : (
    <Avatar
      memberId={payload.ownerId}
      name={payload.ownerName}
      src={payload.ownerSrc}
      size="xs"
      decorative
    />
  )
}
