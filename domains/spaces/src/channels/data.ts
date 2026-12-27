import {
  useAnswer,
  useKept,
  useOnScreen,
  useQueue,
  type Reading,
} from '@aster/platform'
import { useState } from 'react'
import type {
  Channel,
  ChannelRefusal,
  ChannelRequest,
  SpaceChannelsApi,
} from './api'

export function channelsReading(
  api: SpaceChannelsApi,
): Reading<readonly Channel[]> {
  return {
    kind: 'preview',
    staleTime: 0,
    name: ['space-channels', api.spaceId],
    read: api.list,
  }
}

function channelReading(
  api: SpaceChannelsApi,
  id: string | undefined,
): Reading<Channel | null> {
  return {
    kind: 'preview',
    staleTime: 0,
    name: ['space-channel', api.spaceId, id],
    read: (signal) =>
      id === undefined ? Promise.resolve(null) : api.channel(id, signal),
  }
}

export function useChannel(api: SpaceChannelsApi, id: string | undefined) {
  return useAnswer({
    ...channelReading(api, id),
    select: (channel) => channel,
  })
}

async function send(api: SpaceChannelsApi, request: ChannelRequest) {
  switch (request.kind) {
    case 'create':
      return api.create(request.body)
    case 'update':
      return api.update(request.id, request.body)
    case 'delete':
      return api.remove(request.id, request.revision)
  }
}

export type Issue = { reason: ChannelRefusal | 'name' | 'secret' | 'reload' }

export function useChannelWrite(
  api: SpaceChannelsApi,
  id: string | undefined,
  onConflict: (current: Channel) => void,
  onClose: () => void,
) {
  const channels = useKept(channelsReading(api))
  const channel = useKept(channelReading(api, id))
  const enqueue = useQueue()
  const present = useOnScreen()
  const [issue, setIssue] = useState<Issue>()
  const [pending, setPending] = useState(false)
  const [issued, setIssued] = useState<string>()

  // Only metadata can enter a query. The write result may include a one-time secret.
  function remember(value: Channel | null) {
    channels.change((previous) => {
      if (!value) return previous.filter((row) => row.id !== id)
      if (!previous.some((row) => row.id === value.id))
        return [...previous, value]
      return previous.map((row) => (row.id === value.id ? value : row))
    })
    void channels.refresh()
  }

  async function reload() {
    setPending(true)
    const current = await channel.read()
    if (!present()) return
    setPending(false)
    if (current === undefined) {
      setIssue({ reason: 'reload' })
      return
    }
    remember(current)
    if (current) onConflict(current)
    setIssue({ reason: current ? 'stale' : 'gone' })
  }

  async function submit(request: ChannelRequest) {
    if (pending || issued !== undefined || !present()) return
    setPending(true)
    setIssue(undefined)
    const result = await enqueue(() => send(api, request))
    if (!present()) return
    if (result === 'stale' && id !== undefined) {
      await reload()
      return
    }
    setPending(false)
    if (typeof result === 'string') {
      if (result === 'gone') remember(null)
      setIssue({ reason: result })
      return
    }
    remember(result?.channel ?? null)
    if (result?.webhookSecret !== undefined) setIssued(result.webhookSecret)
    else onClose()
  }

  return {
    issue,
    setIssue,
    issued,
    pending,
    submit,
    reload,
    gone: issue?.reason === 'gone',
    needsReload: issue?.reason === 'reload',
  }
}
