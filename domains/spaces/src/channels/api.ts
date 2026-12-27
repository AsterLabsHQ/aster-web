import type { CancellationSignal } from '@aster/platform'

export const channelKinds = ['webhook', 'feishu_bot'] as const
type ChannelKind = (typeof channelKinds)[number]
export type Channel = {
  readonly id: string
  readonly spaceId: string
  readonly name: string
  readonly kind: ChannelKind
  readonly enabled: boolean
  readonly endpointHost: string
  readonly signingConfigured: boolean
  readonly revision: number
  readonly createdAt: string
  readonly updatedAt: string
}

type Create = {
  readonly name: string
  readonly enabled: boolean
  readonly endpointUrl: string
} & (
  | { readonly kind: 'webhook' }
  | { readonly kind: 'feishu_bot'; readonly signingSecret?: string }
)

type Update = {
  readonly expectedRevision: number
  readonly name?: string
  readonly enabled?: boolean
  readonly endpointUrl?: string
  readonly signingSecret?: string
  readonly rotateWebhookSecret?: true
}

export type ChannelRequest =
  | { readonly kind: 'create'; readonly body: Create }
  | { readonly kind: 'update'; readonly id: string; readonly body: Update }
  | { readonly kind: 'delete'; readonly id: string; readonly revision: number }

export type ChannelRefusal =
  | 'stale'
  | 'gone'
  | 'forbidden'
  | 'invalid'
  | 'endpoint'
  | 'signing'
  | 'link'
  | 'failed'

type Saved = Promise<
  | ChannelRefusal
  | { readonly channel: Channel; readonly webhookSecret?: string }
>

export type SpaceChannelsApi = {
  readonly spaceId: string
  readonly list: (signal: CancellationSignal) => Promise<readonly Channel[]>
  readonly channel: (
    id: string,
    signal: CancellationSignal,
  ) => Promise<Channel | null>
  readonly create: (body: Create) => Saved
  readonly update: (id: string, body: Update) => Saved
  readonly remove: (
    id: string,
    revision: number,
  ) => Promise<ChannelRefusal | undefined>
  readonly copy: (value: string) => Promise<boolean>
}
