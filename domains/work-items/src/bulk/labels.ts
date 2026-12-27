import { useMessages } from '@aster/i18n/bulk'
import type { SelectionCommand } from './registry'

export function useBulkLabels() {
  const t = useMessages()
  return {
    labelOf: (text: SelectionCommand['text']) => t(text),
    history: t('jobHistory'),
  }
}
