import type { Message } from '@aster/i18n/project-settings'

export const audiences = ['project', 'participants'] as const
export type Audience = (typeof audiences)[number]

const looks: Readonly<
  Record<Audience, { readonly name: Message; readonly detail: Message }>
> = {
  project: { name: 'accessProject', detail: 'accessProjectDetail' },
  participants: {
    name: 'accessParticipants',
    detail: 'accessParticipantsDetail',
  },
}
export const lookOfAudience = (audience: Audience) => looks[audience]
export const audienceOf = (participants: boolean): Audience =>
  participants ? 'participants' : 'project'
export const isNarrow = (audience: Audience) => audience === 'participants'
