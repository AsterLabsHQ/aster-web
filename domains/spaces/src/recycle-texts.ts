import type { useMessages } from '@aster/i18n/spaces'
import type { RecycleRefusal } from './data/recycle-bin'

type Translate = ReturnType<typeof useMessages>

export function recycleRefusalText(t: Translate, refusal: RecycleRefusal) {
  switch (refusal) {
    case 'forbidden':
      return t('recycleForbidden')
    case 'gone':
      return t('recycleGone')
    case 'stale':
      return t('recycleStale')
    case 'nameMismatch':
      return t('recycleNameMismatch')
    case 'linked':
      return t('recycleLinked')
    case 'failed':
      return t('recordFailed')
  }
}
