import { useMessages } from '@aster/i18n/bulk'
import type { SelectionCommand } from './registry'

export function useBulkLabels() {
  const t = useMessages()
  return {
    labelOf: (text: SelectionCommand['text']) => t(text),
    busyLabel: (text: SelectionCommand['text']) =>
      t('bulkRunning', { action: t(text) }),
    history: t('jobHistory'),
  }
}
