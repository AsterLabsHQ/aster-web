import type { Project } from '@aster/spaces'
import {
  RecycleBinPage,
  RecycleProjectDialog as ProjectRecycleDialog,
} from '@aster/spaces/recycle-bin'
import type { ConfirmDialogProps } from '@aster/ui'
import { useState } from 'react'
import { part } from './part'
import { openRecycleBin } from './server/recycle-bin'
import { useFrame, type Surroundings } from './surroundings'

const Views = part(async () => (await import('./panorama-bin')).ViewsInBin)
export function RecycleBinRoute() {
  const { places, api } = useFrame()
  const [bin] = useState(() => openRecycleBin(api.server))
  return (
    <RecycleBinPage places={places} api={bin}>
      <Views waiting={null}>{(Section) => <Section />}</Views>
    </RecycleBinPage>
  )
}

export function RecycleProjectDialog({
  places,
  api,
  project,
  open,
  returnFocus,
  onClose,
  onClosed,
}: Pick<Surroundings, 'places' | 'api'> & {
  readonly project: Project
  readonly onClose: () => void
} & Pick<ConfirmDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const [bin] = useState(() => openRecycleBin(api.server))
  return (
    <ProjectRecycleDialog
      places={places}
      api={bin}
      project={project}
      open={open}
      returnFocus={returnFocus}
      onClose={onClose}
      onClosed={onClosed}
    />
  )
}
