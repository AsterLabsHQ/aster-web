import { AgentAvatar, Avatar } from '@aster/ui'
import type { PersonChoice } from '@aster/view-query'

export function PersonAvatar({ person }: { person: PersonChoice }) {
  return person.agent === true ? (
    <AgentAvatar name={person.label} decorative />
  ) : (
    <Avatar
      memberId={person.id}
      name={person.label}
      src={person.src}
      decorative
    />
  )
}
