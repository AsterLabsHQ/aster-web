import { useMessages } from '@aster/i18n/work-items'
import type { ReorderLabels } from '@aster/ui'

export function useReorderLabels(): ReorderLabels {
  const t = useMessages()
  return {
    move: (name) => t('reorderMove', { name }),
    position: (name, position, total) =>
      t('reorderPosition', { name, position, total }),
    up: t('reorderUp'),
    down: t('reorderDown'),
  }
}
