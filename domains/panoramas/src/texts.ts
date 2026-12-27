import { useMessages, type Message } from '@aster/i18n/panoramas'
import type { SearchSelectProps } from '@aster/ui'
import type { Refusal } from './data/api'

export function useChoices(): SearchSelectProps['labels'] {
  const t = useMessages()
  return {
    search: t('gridFilterOptions'),
    empty: t('gridNoMatches'),
    searching: t('gridSearching'),
    failed: t('gridSearchFailed'),
    clear: t('gridClearSelection'),
    overflowText: (count) => t('gridMore', { count }),
    overflowLabel: (count) => t('gridMoreLabel', { count }),
  }
}

function refusalText(reason: Refusal): Message {
  switch (reason) {
    case 'stale':
      return 'panoStale'
    case 'gone':
      return 'placeGone'
    case 'forbidden':
      return 'panoForbidden'
    case 'invalid':
      return 'panoInvalid'
    case 'failed':
      return 'recordFailed'
    case 'source':
      return 'panoBadSource'
    case 'mapping':
      return 'panoBadMapping'
    case 'authority':
      return 'panoAuthority'
    case 'defaults':
      return 'panoBadDefaults'
    case 'cursor':
      return 'panoCursor'
    case 'limit':
      return 'panoLimit'
    case 'access':
      return 'panoBadAccess'
    case 'membership':
      return 'panoBadRecord'
    case 'filter':
      return 'panoBadFilter'
  }
}

export function useRefusal() {
  const t = useMessages()
  return (reason: Refusal) => t(refusalText(reason))
}
