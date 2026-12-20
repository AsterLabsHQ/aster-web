import { Dialog } from '@base-ui/react/dialog'
import { Drawer } from '@base-ui/react/drawer'
import { cva } from 'class-variance-authority'

const scrim = cva(
  'fixed inset-0 bg-scrim transition-opacity duration-slow ease-enter data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast',
  { variants: { layer: { dialog: 'z-dialog', drawer: 'z-drawer' } } },
)

export function DialogScrim() {
  return <Dialog.Backdrop className={scrim({ layer: 'dialog' })} />
}

export function DrawerScrim() {
  return <Drawer.Backdrop className={scrim({ layer: 'drawer' })} />
}
