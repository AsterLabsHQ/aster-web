import type {
  PreferencesApi,
  PreferenceRefusal,
} from '@aster/inbox/preferences'
import { HttpError } from '@aster/transport'
import { connectPreferences } from '@aster/transport/preferences'
import { settle, type Server } from './guard'

function refusal(error: unknown): PreferenceRefusal {
  if (!(error instanceof HttpError))
    return error instanceof Error && error.message === 'TRANSPORT_BODY'
      ? 'invalid'
      : 'failed'
  if (error.recovery === 'diff') return 'conflict'
  switch (error.status) {
    case 400:
      return 'invalid'
    case 403:
      return 'forbidden'
    default:
      return 'failed'
  }
}

export function openPreferences({ token, guard }: Server): PreferencesApi {
  const api = connectPreferences(token)
  const settled = settle(guard, refusal)
  return {
    read: (signal) => guard(api.readPreferences(signal)),
    save: (body) => settled(api.updatePreferences(body)),
  }
}
