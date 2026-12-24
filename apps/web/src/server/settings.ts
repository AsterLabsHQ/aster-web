import type { SettingsApi, SettingsRefusal } from '@aster/spaces'
import { HttpError } from '@aster/transport'
import { connectSettings } from '@aster/transport/settings'
import { settle, type Server } from './guard'

function settingsRefusal(error: unknown): SettingsRefusal {
  if (!(error instanceof HttpError))
    // The contract does not allow it, so it was not even sent.
    return error instanceof Error && error.message === 'TRANSPORT_BODY'
      ? 'invalid'
      : 'failed'
  if (error.recovery === 'diff') return 'stale'
  switch (error.status) {
    case 400:
      return 'invalid'
    case 403:
      return 'forbidden'
    case 404:
      return 'gone'
    default:
      return 'failed'
  }
}

export function openSettings({ token, guard }: Server): SettingsApi {
  const api = connectSettings(token)
  const settled = settle(guard, settingsRefusal)
  return {
    read: (spaceId, signal) => guard(api.readSpaceSettings(spaceId, signal)),
    save: (spaceId, body) => settled(api.changeSpaceSettings(spaceId, body)),
  }
}
