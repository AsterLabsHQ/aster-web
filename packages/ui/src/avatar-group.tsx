import { cva } from 'class-variance-authority'
import { AgentAvatar, Avatar, type AvatarSize } from './avatar'
import { Box } from './layout'

export type AvatarGroupProps = {
  people: readonly {
    memberId: string
    name: string
    src?: string | undefined
    agent?: boolean | undefined
  }[]
  max?: number
  size?: AvatarSize
  label: string
  overflowText: (hidden: number) => string
  overflowLabel: (hidden: number) => string
}

const overflowChip = cva(
  'inline-flex shrink-0 items-center justify-center rounded-full bg-muted px-1 font-medium text-muted-foreground tabular-nums ring-2 ring-card select-none',
  {
    variants: {
      size: {
        xs: 'h-4 min-w-4 text-micro',
        sm: 'h-5 min-w-5 text-caption',
        md: 'h-6 min-w-6 text-caption',
        lg: 'h-7 min-w-7 text-body',
      },
    },
  },
)

export function AvatarGroup({
  people,
  max = 3,
  size = 'sm',
  label,
  overflowText,
  overflowLabel,
}: AvatarGroupProps) {
  const limit = Math.max(0, max)
  const visible = people.slice(0, limit)
  const hidden = Math.max(0, people.length - visible.length)
  return (
    <div className="inline-flex items-center">
      <span className="sr-only">{label}</span>
      <div className="inline-flex items-center -space-x-1">
        {visible.map((person) => (
          <Box
            key={person.memberId}
            className="inline-flex rounded-full ring-2 ring-card"
          >
            {person.agent === true ? (
              <AgentAvatar name={person.name} size={size} decorative />
            ) : (
              <Avatar
                memberId={person.memberId}
                name={person.name}
                src={person.src}
                size={size}
                decorative
              />
            )}
          </Box>
        ))}
        {hidden > 0 && (
          <span className={overflowChip({ size })}>
            <span aria-hidden="true">{overflowText(hidden)}</span>
            <span className="sr-only">{overflowLabel(hidden)}</span>
          </span>
        )}
      </div>
    </div>
  )
}
