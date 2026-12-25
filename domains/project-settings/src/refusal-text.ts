import type { useMessages } from '@aster/i18n/project-settings'
import type { Refusal } from './api'

const texts = {
  stale: 'definitionStale',
  repreview: 'definitionRepreview',
  forbidden: 'definitionForbidden',
  gone: 'definitionGone',
  refused: 'definitionRefused',
  failed: 'definitionFailed',
} as const satisfies Record<Refusal, string>

export function refusalText(
  t: ReturnType<typeof useMessages>,
  refusal: Refusal,
) {
  return t(texts[refusal])
}
