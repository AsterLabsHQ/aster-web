import { useMessages } from '@aster/i18n'
import type { WorkItemType } from './types'

export function useTypeLabel() {
  const t = useMessages()
  return (type: WorkItemType) => {
    switch (type) {
      case 'home':
        return t('home')
      case 'requirement':
        return t('timelineTypeRequirement')
      case 'defect':
        return t('timelineTypeDefect')
      case 'task':
        return t('timelineTypeTask')
      case 'iteration':
        return t('itemsTypeIteration')
      case 'version':
        return t('itemsTypeVersion')
      case 'topic':
        return t('itemsTypeTopic')
      case 'chart':
        return t('itemsTypeChart')
    }
  }
}
