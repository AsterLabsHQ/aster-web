import * as z from 'zod/mini'
import {
  channelId,
  channelKind,
  channelName,
  choice,
  uniqueChannels,
} from './channel-choice'
import { conflicts } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  moment,
  positiveRevision,
  read,
  remove,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

function validHost(host: string) {
  if (
    host.length > 253 ||
    !host.includes('.') ||
    /^\d+(?:\.\d+){3}$/.test(host)
  )
    return false
  return host
    .split('.')
    .every(
      (label) =>
        /^[a-zA-Z0-9-]{1,63}$/.test(label) &&
        !label.startsWith('-') &&
        !label.endsWith('-'),
    )
}

const channel: z.ZodMiniType<Schemas['NotificationChannel']> = z.strictObject({
  ...choice.shape,
  spaceId: id,
  enabled: z.boolean(),
  endpointHost: z.string().check(z.refine(validHost)),
  signingConfigured: z.boolean(),
  revision: positiveRevision,
  createdAt: moment,
  updatedAt: moment,
})
const list: z.ZodMiniType<Schemas['NotificationChannelList']> = z.strictObject({
  items: z.array(channel).check(z.refine(uniqueChannels)),
})
const result: z.ZodMiniType<Schemas['NotificationChannelResult']> =
  z.strictObject({
    channel,
    webhookSecret: z.exactOptional(z.string().check(z.minLength(1))),
  })
const endpointUrl = z.url({ protocol: /^https$/ }).check(
  z.refine((value: string) => {
    const host = /^https:\/\/([a-zA-Z0-9.-]+)(?::443)?(?:\/[^\\?#\s]*)?$/.exec(
      value,
    )?.[1]
    return (
      host !== undefined &&
      validHost(host) &&
      !/[\p{Cc}\p{Cs}]|%(?![\da-fA-F]{2})/u.test(value)
    )
  }),
)
const optional = {
  enabled: z.exactOptional(z.boolean()),
  signingSecret: z.exactOptional(
    z
      .string()
      .check(
        z.refine(
          (value: string) =>
            !/[\r\n\p{Cs}]/u.test(value) && !value.includes('\0'),
        ),
      ),
  ),
}
type Create = Body<'createSpaceNotificationChannel'>
type NewChannel = Omit<Create, 'enabled'> & Partial<Pick<Create, 'enabled'>>
const create: z.ZodMiniType<NewChannel> = z
  .strictObject({
    ...optional,
    kind: channelKind,
    name: channelName,
    endpointUrl,
  })
  .check(
    z.refine(
      ({ kind, signingSecret }) =>
        kind === 'feishu_bot' || signingSecret === undefined,
    ),
  )

const update: z.ZodMiniType<Body<'updateSpaceNotificationChannel'>> = z
  .strictObject({
    ...optional,
    expectedRevision: positiveRevision,
    name: z.exactOptional(channelName),
    endpointUrl: z.exactOptional(endpointUrl),
    rotateWebhookSecret: z.exactOptional(z.boolean()),
  })
  .check(
    z.refine(
      ({ signingSecret, rotateWebhookSecret }) =>
        signingSecret === undefined || !rotateWebhookSecret,
    ),
  )

const root = '/open/v1/spaces/{spaceId}/notification-channels'
const one = root + '/{channelId}'
type CountBytes = (text: string) => number
function registry(bytes: CountBytes): Registry {
  function validSize({
    endpointUrl,
    signingSecret,
  }: {
    endpointUrl?: string
    signingSecret?: string
  }) {
    return (
      (endpointUrl === undefined || bytes(endpointUrl) <= 2048) &&
      (signingSecret === undefined || bytes(signingSecret) <= 512)
    )
  }
  return [
    ['listSpaceNotificationChannels', read(root)],
    ['getSpaceNotificationChannel', read(one)],
    [
      'createSpaceNotificationChannel',
      {
        ...send('POST', root, create.check(z.refine(validSize))),
        statuses: [201],
      },
    ],
    [
      'updateSpaceNotificationChannel',
      { ...send('PATCH', one, update.check(z.refine(validSize))), conflicts },
    ],
    [
      'deleteSpaceNotificationChannel',
      { ...remove(one), query: ['revision'], conflicts },
    ],
  ]
}

type Target = { spaceId: string; channelId: string }
function params({ spaceId, channelId: key }: Target) {
  return { spaceId, channelId: channelId.parse(key) }
}
function received(
  value: unknown,
  spaceId: string,
  secret: boolean,
  target?: string,
) {
  const answer = result.safeParse(value)
  if (
    !answer.success ||
    answer.data.channel.spaceId !== spaceId ||
    (target !== undefined && answer.data.channel.id !== target) ||
    secret !== (answer.data.webhookSecret !== undefined) ||
    (secret && answer.data.channel.kind !== 'webhook')
  )
    throw Error('CHANNEL_RESPONSE')
  return answer.data
}

export function connectSpaceChannels(token: Token, bytes: CountBytes) {
  const request = createTransport(registry(bytes), token)
  return {
    listSpaceNotificationChannels: async (
      spaceId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('listSpaceNotificationChannels', {
        params: { spaceId },
        signal,
      })
      const { items } = list.parse(value)
      if (items.some((item) => item.spaceId !== spaceId))
        throw Error('CHANNEL_SPACE')
      return items
    },
    getSpaceNotificationChannel: async (
      target: Target,
      signal: Cancellation,
    ) => {
      const { value } = await request('getSpaceNotificationChannel', {
        params: params(target),
        signal,
      })
      const item = channel.parse(value)
      if (item.spaceId !== target.spaceId || item.id !== target.channelId)
        throw Error('CHANNEL_TARGET')
      return item
    },
    createSpaceNotificationChannel: async (
      spaceId: string,
      body: NewChannel,
    ) => {
      const { value } = await request('createSpaceNotificationChannel', {
        params: { spaceId },
        body,
      })
      const answer = received(value, spaceId, body.kind === 'webhook')
      if (answer.channel.kind !== body.kind) throw Error('CHANNEL_KIND')
      return answer
    },
    updateSpaceNotificationChannel: async (
      target: Target,
      body: Body<'updateSpaceNotificationChannel'>,
    ) => {
      const { value } = await request('updateSpaceNotificationChannel', {
        params: params(target),
        body,
      })
      return received(
        value,
        target.spaceId,
        body.rotateWebhookSecret === true,
        target.channelId,
      )
    },
    deleteSpaceNotificationChannel: async (
      target: Target,
      revision: number,
    ) => {
      await request('deleteSpaceNotificationChannel', {
        params: params(target),
        query: { revision: String(positiveRevision.parse(revision)) },
      })
      return undefined
    },
  }
}
