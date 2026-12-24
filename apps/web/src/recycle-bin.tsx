import type { Project } from '@aster/spaces'
import {
  RecycleBinPage,
  RecycleProjectDialog as ProjectRecycleDialog,
} from '@aster/spaces/recycle-bin'
import type { ConfirmDialogProps } from '@aster/ui'
import type { Surroundings } from './work'

// Spaces and projects in the recycle bin, for their administrators.
export function RecycleBinRoute({ places, api }: Surroundings) {
  return <RecycleBinPage places={places} api={api.recycleBin} />
}

export function RecycleProjectDialog({
  places,
  api,
  project,
  open,
  returnFocus,
  onClose,
  onClosed,
}: Omit<Surroundings, 'me'> & {
  readonly project: Project
  readonly onClose: () => void
} & Pick<ConfirmDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  return (
    <ProjectRecycleDialog
      places={places}
      api={api.recycleBin}
      project={project}
      open={open}
      returnFocus={returnFocus}
      onClose={onClose}
      onClosed={onClosed}
    />
  )
}
