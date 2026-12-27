import { useMessages } from '@aster/i18n/metrics'
import type { MetricFailure } from './data/api'

export function useReason() {
  const t = useMessages()
  return function reason(failure: MetricFailure = 'failed'): string {
    switch (failure) {
      case 'conflict':
        return t('mbChanged')
      case 'staleSource':
        return t('mbStale')
      case 'unavailable':
        return t('mbUnavailable')
      case 'forbidden':
        return t('mbForbidden')
      case 'missing':
        return t('memberGone')
      case 'invalid':
        return t('mbInvalid')
      case 'limit':
        return t('mbLimit')
      case 'snapshot':
        return t('mbSnapshot')
      case 'failed':
        return t('mbFailed')
    }
  }
}
