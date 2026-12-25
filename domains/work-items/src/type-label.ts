import { useMessages } from '@aster/i18n/work-items'
import type { WorkItemType } from './types'

export function useTypeLabel() {
  const t = useMessages()
  return (type: WorkItemType) => {
    switch (type) {
      case 'home':
        return t('home')
      case 'requirement':
        return t('requirement')
      case 'defect':
        return t('defect')
      case 'task':
        return t('task')
      case 'iteration':
        return t('iteration')
      case 'version':
        return t('version')
      case 'topic':
        return t('topic')
      case 'chart':
        return t('chart')
    }
  }
}
