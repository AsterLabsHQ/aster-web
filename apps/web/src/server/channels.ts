import { copyText } from '@aster/platform/browser'
import type { ChannelRefusal, SpaceChannelsApi } from '@aster/spaces/settings'
import { HttpError } from '@aster/transport'
import { connectSpaceChannels } from '@aster/transport/channels'
import { bytes } from '@aster/ui'
import { orNull, settle, type Server } from './guard'

export function channelRefusal(error: unknown): ChannelRefusal {
  if (!(error instanceof HttpError))
    return error instanceof Error && error.message === 'TRANSPORT_BODY'
      ? 'invalid'
      : 'failed'
  if (error.status === 403) return 'forbidden'
  if (error.status === 404) return 'gone'
  if (error.status === 409 && error.code === 'stale_revision') return 'stale'
  if (error.status === 400)
    return error.code === 'invalid_notification_channel_endpoint'
      ? 'endpoint'
      : 'invalid'
  if (error.status === 503) {
    if (error.code === 'notification_channel_signing_unavailable')
      return 'signing'
    if (error.code === 'notification_channel_link_unavailable') return 'link'
  }
  return 'failed'
}

export function openSpaceChannels(
  { token, guard }: Server,
  spaceId: string,
  onLost: () => void,
): SpaceChannelsApi {
  const api = connectSpaceChannels(token, bytes)
  async function checked<Value>(request: Promise<Value>) {
    try {
      return await guard(request)
    } catch (error) {
      if (
        error instanceof HttpError &&
        (error.status === 403 || error.code === 'space_not_found')
      )
        onLost()
      throw error
    }
  }
  const write = settle(checked, channelRefusal)
  return {
    spaceId,
    list: (signal) =>
      checked(api.listSpaceNotificationChannels(spaceId, signal)),
    channel: (channelId, signal) =>
      orNull(
        checked(
          api.getSpaceNotificationChannel({ spaceId, channelId }, signal),
        ),
      ),
    create: (body) => write(api.createSpaceNotificationChannel(spaceId, body)),
    update: (channelId, body) =>
      write(api.updateSpaceNotificationChannel({ spaceId, channelId }, body)),
    remove: (channelId, revision) =>
      write(
        api.deleteSpaceNotificationChannel({ spaceId, channelId }, revision),
      ),
    copy: copyText,
  }
}
