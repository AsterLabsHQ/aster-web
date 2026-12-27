import type { useMessages } from '@aster/i18n/space-settings'
import type { Channel } from './api'
import type { Issue } from './data'

type Text = ReturnType<typeof useMessages>

export function channelKind(t: Text, kind: Channel['kind']) {
  return t(kind === 'webhook' ? 'channelWebhook' : 'channelFeishu')
}

export function channelState(t: Text, { enabled }: Channel) {
  return t(enabled ? 'channelOn' : 'channelOff')
}

export function channelDetail(
  t: Text,
  { endpointHost, signingConfigured }: Channel,
) {
  return t('channelDetail', {
    host: endpointHost,
    signing: t(signingConfigured ? 'channelSigned' : 'channelUnsigned'),
  })
}

export function channelSummary(t: Text, channel: Channel) {
  return t('channelSummary', {
    name: channel.name,
    kind: channelKind(t, channel.kind),
    state: channelState(t, channel),
    detail: channelDetail(t, channel),
  })
}

export function issueText(t: Text, issue: Issue | undefined) {
  switch (issue?.reason) {
    case 'stale':
      return t('channelStale')
    case 'reload':
      return t('channelReload')
    case 'gone':
      return t('channelGone')
    case 'invalid':
      return t('channelInvalid')
    case 'endpoint':
      return t('channelInvalidEndpoint')
    case 'name':
      return t('channelInvalidName')
    case 'secret':
      return t('channelInvalidSecret')
    case 'forbidden':
      return t('channelsAdminOnly')
    case 'signing':
      return t('channelSigningUnavailable')
    case 'link':
      return t('channelLinkUnavailable')
    case 'failed':
      return t('channelFailed')
    case undefined:
      return undefined
  }
}
