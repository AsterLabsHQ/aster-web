import type { DetailDrawerProps } from '@aster/ui'
import type { RecordPlace } from './api'

// An item that a page asks to show beside it.
export type OpenedWork = {
  // The place stays while the drawer slides out.
  readonly open: boolean
  readonly place: RecordPlace
  readonly onClose: () => void
  readonly onChanged: () => void
} & Pick<DetailDrawerProps, 'focusRequest' | 'returnFocus'>
