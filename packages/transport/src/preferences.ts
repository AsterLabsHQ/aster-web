import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  displayKind,
  id,
  read,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

// Kinds added by a newer server go back unmodified, including in the email filter.
type Preferences = Omit<
  Schemas['MemberNotificationPreferences'],
  'mutedKinds' | 'email'
> & {
  mutedKinds: string[]
  email: Omit<Schemas['EmailNotificationPreferences'], 'kinds'> & {
    kinds: string[]
  }
}
type Update = Omit<
  Body<'updateMemberNotificationPreferences'>,
  'mutedKinds' | 'email'
> & {
  mutedKinds: string[]
  email?: Omit<Schemas['UpdateEmailNotificationPreferences'], 'kinds'> & {
    kinds?: string[]
  }
}

const unique = z.refine<string[]>(
  (values) => new Set(values).size === values.length,
)
const required = new Set<string>([
  'comment_mention',
  'comment_reply',
  'space_access_review',
  'project_access_review',
  'agent_question',
])
const revision = z.int().check(z.nonnegative())
const lists = {
  mutedKinds: z.array(displayKind).check(
    unique,
    z.refine((values) => values.every((kind) => !required.has(kind))),
  ),
  mutedProjectIds: z.array(id).check(z.maxLength(200), unique),
}
const mode = z.enum(['off', 'instant', 'daily'])
const kinds = z.array(displayKind).check(z.maxLength(50), unique)
const timeZone = z.string().check(z.minLength(1), z.maxLength(128))
const dailyHour = z.int().check(z.minimum(0), z.maximum(23))
const preferences: z.ZodMiniType<Preferences> = z.strictObject({
  revision,
  ...lists,
  email: z.strictObject({
    mode,
    kinds,
    timeZone,
    dailyHour,
    address: z.exactOptional(z.string()),
  }),
})
const update: z.ZodMiniType<Update> = z.strictObject({
  expectedRevision: revision,
  ...lists,
  email: z.exactOptional(
    z.strictObject({
      mode,
      kinds: z.exactOptional(kinds),
      timeZone: z.exactOptional(timeZone),
      dailyHour: z.exactOptional(dailyHour),
    }),
  ),
})
const path = '/open/v1/me/notification-preferences'
const registry: Registry = [
  ['getMemberNotificationPreferences', read(path)],
  [
    'updateMemberNotificationPreferences',
    {
      ...send('PUT', path, update),
      conflicts: { stale_revision: 'diff' },
    },
  ],
]

export function connectPreferences(token: Token) {
  const request = createTransport(registry, token)
  return {
    readPreferences: async (signal: Cancellation) => {
      const { value } = await request('getMemberNotificationPreferences', {
        signal,
      })
      return preferences.parse(value)
    },
    updatePreferences: async (body: Update) => {
      const { value } = await request('updateMemberNotificationPreferences', {
        body,
      })
      return preferences.parse(value)
    },
  }
}
