import { avatarTints, type AvatarTint } from '@aster/tokens'
import { Bot } from '@aster/ui/icons'
import { Avatar as BaseAvatar } from '@base-ui/react/avatar'
import { cva } from 'class-variance-authority'
import { Box } from './layout'

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg'

export type AvatarProps = {
  memberId: string
  name: string
  src?: string | undefined
  size?: AvatarSize
  decorative?: boolean
}

export type AgentAvatarProps = {
  name: string
  size?: AvatarSize
  decorative?: boolean
}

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

const graphemeSegmenter = new Intl.Segmenter(undefined, {
  granularity: 'grapheme',
})

// FNV-1a 32-bit over UTF-16 code units gives a stable tint per member id.
export function avatarTint(memberId: string): AvatarTint {
  let hash = 0x811c9dc5
  for (let i = 0; i < memberId.length; i += 1) {
    hash ^= memberId.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  const index = (hash >>> 0) % avatarTints.length
  const tint = avatarTints.at(index)
  if (tint === undefined) throw new Error('AVATAR_TINT_INVARIANT')
  return tint
}

export function avatarInitial(name: string): string {
  const trimmed = name.trim()
  if (trimmed.length === 0) return '?'
  for (const { segment } of graphemeSegmenter.segment(trimmed)) {
    return /^\p{Script=Latin}/u.test(segment)
      ? segment.toLocaleUpperCase()
      : segment
  }
  return '?'
}

const avatarRoot = cva(
  'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full select-none',
  {
    variants: {
      size: {
        xs: 'size-4',
        sm: 'size-5',
        md: 'size-6',
        lg: 'size-7',
      },
    },
  },
)

const avatarFallback = cva(
  'flex size-full items-center justify-center font-medium',
  {
    variants: {
      size: {
        xs: 'text-micro',
        sm: 'text-caption',
        md: 'text-caption',
        lg: 'text-body',
      },
      tint: {
        1: 'bg-avatar-1 text-avatar-1-foreground',
        2: 'bg-avatar-2 text-avatar-2-foreground',
        3: 'bg-avatar-3 text-avatar-3-foreground',
        4: 'bg-avatar-4 text-avatar-4-foreground',
        5: 'bg-avatar-5 text-avatar-5-foreground',
        6: 'bg-avatar-6 text-avatar-6-foreground',
      },
    },
  },
)

const agentAvatar = cva(
  'inline-flex shrink-0 items-center justify-center rounded-full bg-foreground text-card select-none',
  {
    variants: {
      size: {
        xs: 'size-4',
        sm: 'size-5',
        md: 'size-6',
        lg: 'size-7',
      },
    },
  },
)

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

export function Avatar({
  memberId,
  name,
  src,
  size = 'sm',
  decorative = false,
}: AvatarProps) {
  const tint = avatarTint(memberId)
  const initial = avatarInitial(name)
  const hasSrc = src !== undefined && src.length > 0
  return (
    <BaseAvatar.Root
      key={src}
      className={avatarRoot({ size })}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative ? true : undefined}
    >
      {hasSrc && (
        <BaseAvatar.Image src={src} alt="" className="size-full object-cover" />
      )}
      <BaseAvatar.Fallback
        data-avatar-initial=""
        translate="no"
        className={avatarFallback({ size, tint })}
      >
        {initial}
      </BaseAvatar.Fallback>
    </BaseAvatar.Root>
  )
}

export function AgentAvatar({
  name,
  size = 'sm',
  decorative = false,
}: AgentAvatarProps) {
  return (
    <span
      className={agentAvatar({ size })}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative ? true : undefined}
    >
      <Bot size={size === 'xs' || size === 'sm' ? 'xs' : 'sm'} />
    </span>
  )
}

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
