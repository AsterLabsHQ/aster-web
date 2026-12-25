import type { useMessages } from '@aster/i18n/work-items'
import type { LinkRefusal } from './api'

export function linkRefusalText(
  t: ReturnType<typeof useMessages>,
  refusal: LinkRefusal,
) {
  switch (refusal) {
    case 'forbidden':
      return t('linksForbidden')
    case 'adminOnly':
      return t('linksAdminOnly')
    case 'gone':
      return t('linksGone')
    case 'limit':
      return t('linksLimit')
    case 'hasParent':
      return t('linksHasParent')
    case 'cycle':
      return t('linksCycle')
    case 'tooDeep':
      return t('linksTooDeep')
    case 'archived':
      return t('linksArchived')
    case 'category':
      return t('linksCategory')
    case 'failed':
      return t('recordFailed')
  }
}
