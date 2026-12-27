import { bytes, isWebAddress } from '@aster/ui'
import type { Channel, ChannelRequest } from './api'

export type Draft = {
  readonly source: Channel | undefined
  readonly name: string
  readonly kind: Channel['kind']
  readonly enabled: boolean
  readonly endpoint: string
  readonly secret: string
  readonly clearSigning: boolean
}

export function channelDraft(source?: Channel): Draft {
  return {
    source,
    name: source?.name ?? '',
    kind: source?.kind ?? 'webhook',
    enabled: source?.enabled ?? true,
    endpoint: '',
    secret: '',
    clearSigning: false,
  }
}

// The server checks where the name resolves when saving and dispatching.
function validEndpoint(value: string) {
  if (
    !isWebAddress(value) ||
    bytes(value) > 2048 ||
    /[\\?#\p{Cc}\p{Cs}]|%(?![\da-fA-F]{2})/u.test(value)
  )
    return false
  const host = /^https:\/\/([a-zA-Z0-9.-]+)(?::443)?(?:\/|$)/.exec(value)?.[1]
  if (
    host === undefined ||
    host.length > 253 ||
    !host.includes('.') ||
    /^\d+(?:\.\d+){3}$/.test(host)
  )
    return false
  return host
    .split('.')
    .every(
      (label) =>
        label.length > 0 &&
        label.length <= 63 &&
        !label.startsWith('-') &&
        !label.endsWith('-'),
    )
}

export function channelProblem({ source, name, endpoint, secret }: Draft) {
  const trimmed = name.trim()
  if (trimmed === '' || Array.from(trimmed).length > 120 || name.includes('\0'))
    return 'name'
  if ((!source || endpoint !== '') && !validEndpoint(endpoint.trim()))
    return 'endpoint'
  if (
    bytes(secret) > 512 ||
    /[\r\n\p{Cs}]/u.test(secret) ||
    secret.includes('\0')
  )
    return 'secret'
  return undefined
}

export function channelRequest(draft: Draft): ChannelRequest {
  const { source, enabled, endpoint, kind, secret, clearSigning } = draft
  const name = draft.name.trim()
  const endpointUrl = endpoint.trim()
  if (!source) {
    const common = { name, enabled, endpointUrl }
    return {
      kind: 'create',
      body:
        kind === 'webhook'
          ? { ...common, kind }
          : {
              ...common,
              kind,
              ...(secret !== '' && { signingSecret: secret }),
            },
    }
  }
  return {
    kind: 'update',
    id: source.id,
    body: {
      expectedRevision: source.revision,
      ...(name !== source.name && { name }),
      ...(enabled !== source.enabled && { enabled }),
      ...(endpointUrl !== '' && { endpointUrl }),
      ...(source.kind === 'feishu_bot' &&
        (clearSigning || secret !== '') && {
          signingSecret: clearSigning ? '' : secret,
        }),
    },
  }
}

export function confirmedRequest(
  action: 'delete' | 'rotate',
  { id, revision }: Channel,
): ChannelRequest {
  return action === 'delete'
    ? { kind: 'delete', id, revision }
    : {
        kind: 'update',
        id,
        body: { expectedRevision: revision, rotateWebhookSecret: true },
      }
}

export function mergeChannel(draft: Draft, latest: Channel): Draft {
  const { source } = draft
  return {
    ...draft,
    source: latest,
    name: draft.name === source?.name ? latest.name : draft.name,
    enabled: draft.enabled === source?.enabled ? latest.enabled : draft.enabled,
    clearSigning: latest.signingConfigured && draft.clearSigning,
  }
}
