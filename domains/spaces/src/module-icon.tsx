import {
  Bookmark,
  Box,
  Clipboard,
  Layers,
  List,
  SquareKanban,
} from '@aster/ui/icons'
import type { ModuleIconKey } from './data/places'

// A type without a symbol of its own shows the layers.
export function moduleIcon(icon: ModuleIconKey | undefined) {
  switch (icon) {
    case 'list':
      return <List />
    case 'board':
      return <SquareKanban />
    case 'box':
      return <Box />
    case 'bookmark':
      return <Bookmark />
    case 'clipboard':
      return <Clipboard />
    case 'layers':
    case undefined:
      return <Layers />
  }
}
