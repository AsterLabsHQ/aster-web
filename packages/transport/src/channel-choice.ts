import * as z from 'zod/mini'
import { distinct } from './fields'
import { recordId, type Schemas } from './operations'

export const channelId = recordId.check(z.lowercase())
export const channelKind = z.enum(['webhook', 'feishu_bot'])
export const channelName = z
  .string()
  .check(
    z.refine((value) => value.trim().length > 0 && [...value].length <= 120),
  )
export const choice = z.strictObject({
  id: channelId,
  name: channelName,
  kind: channelKind,
}) satisfies z.ZodMiniType<Schemas['NotificationChannelChoice']>

export function uniqueChannels(items: readonly { id: string }[]) {
  return distinct(items.map(({ id }) => id))
}

export const choices: z.ZodMiniType<Schemas['NotificationChannelChoiceList']> =
  z.strictObject({
    items: z.array(choice).check(z.refine(uniqueChannels)),
  })
